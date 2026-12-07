package search

import (
	"context"
	"database/sql"
	"encoding/json"
	"strings"

	"github.com/jmoiron/sqlx"
)

// Torrent is a frozen, eligible downloader observation. Identity comes from
// current persisted task hash, rather than a potentially older cached TaskID.
type Torrent struct {
	Hash, Name, State string
	Progress          float64
	Conflict          bool
}
type WorkItem struct {
	Key            string  `db:"key"`
	TaskID         string  `db:"task_id"`
	Code           string  `db:"code"`
	Hash           string  `db:"hash"`
	Name           string  `db:"name"`
	State          string  `db:"state"`
	Progress       float64 `db:"progress"`
	Conflict       bool    `db:"conflict"`
	TorrentMatched bool    `db:"torrent_matched"`
}
type WorkPage struct {
	Items []WorkItem
	Total int
}

const workObservations = `WITH observed AS (
 SELECT lower(json_extract(value,'$.Hash')) hash,json_extract(value,'$.Name') name,
 json_extract(value,'$.State') state,
 json_extract(value,'$.Progress') progress,json_extract(value,'$.Conflict') observed_conflict,
 instr(lower(json_extract(value,'$.Name')||' '||json_extract(value,'$.Hash')),lower(:query))>0 matched,
 lower(json_extract(value,'$.Name'))=lower(:query) OR lower(json_extract(value,'$.Hash'))=lower(:query) exact
 FROM json_each(:torrents)
), hashes AS (
 SELECT lower(COALESCE(NULLIF(torrent_hash,''),torrent_identity_hash)) hash,
 count(*) binding_count,min(task_id) task_id FROM task_downloads
 GROUP BY lower(COALESCE(NULLIF(torrent_hash,''),torrent_identity_hash))
), bound AS (
 SELECT o.*,CASE WHEN NOT o.observed_conflict AND h.binding_count=1 THEN h.task_id ELSE '' END task_id,
 o.observed_conflict OR COALESCE(h.binding_count,0)>1 conflict
 FROM observed o LEFT JOIN hashes h ON h.hash=o.hash
)`

// Work merges before LIMIT/OFFSET. Either side may match, while a selected task
// still carries its eligible torrent even when that torrent name did not match.
// An orphan, cleared binding or conflict remains a standalone torrent.
func (r *Reader) Work(ctx context.Context, query string, actors []Actor, torrents []Torrent, page, size int) (WorkPage, error) {
	query = strings.TrimSpace(query)
	torJSON, _ := json.Marshal(torrents)
	predicate := strings.Replace(taskSearchPredicate, "?", ":query", 1)
	predicate = strings.Replace(predicate, "?", ":actors", 1)
	cte := workObservations + `, results AS (
 SELECT 'task'||char(58)||t.id key,t.id task_id,t.code,COALESCE(b.hash,'') hash,COALESCE(b.name,'') name,
 COALESCE(b.state,'') state,COALESCE(b.progress,0) progress,0 conflict,COALESCE(b.matched,0) torrent_matched,
 CASE WHEN lower(t.id)=lower(:query) OR lower(t.code)=lower(:query) OR b.exact THEN 0
 WHEN lower(COALESCE(json_extract(t.film_json,'$.Title'),''))=lower(:query) THEN 1 ELSE 2 END rank,
 CASE WHEN t.stage_status='BLOCKED' THEN 0 WHEN t.stage!='COMPLETED' THEN 1 ELSE 2 END priority,t.created_at created
 ` + taskSearchFrom + ` LEFT JOIN bound b ON b.task_id=t.id
 WHERE (` + predicate + `) OR b.matched
 UNION ALL
 SELECT 'torrent'||char(58)||hash,'','',hash,name,state,progress,conflict,matched,
 CASE WHEN exact THEN 0 ELSE 2 END,CASE WHEN conflict THEN 0 ELSE 2 END,''
 FROM bound WHERE task_id='' AND matched
)`
	args := map[string]any{"query": query, "actors": actorJSON(actors), "torrents": string(torJSON), "limit": size, "offset": (page - 1) * size}
	out := WorkPage{Items: []WorkItem{}}
	tx, err := r.DB.BeginTxx(ctx, &sql.TxOptions{ReadOnly: true})
	if err != nil {
		return out, err
	}
	defer tx.Rollback()
	count, values, err := sqlx.Named(cte+` SELECT count(*) FROM results`, args)
	if err != nil {
		return out, err
	}
	if err = tx.GetContext(ctx, &out.Total, count, values...); err != nil {
		return out, err
	}
	rows, values, err := sqlx.Named(cte+` SELECT key,task_id,code,hash,name,state,progress,conflict,torrent_matched FROM results ORDER BY rank,priority,created DESC,key LIMIT :limit OFFSET :offset`, args)
	if err != nil {
		return out, err
	}
	if err = tx.SelectContext(ctx, &out.Items, rows, values...); err != nil {
		return out, err
	}
	return out, tx.Commit()
}
