// Package search supplies read-only projections of existing Moji records. It
// owns no persisted state and never performs task or subscription transitions.
package search

import (
	"context"
	"encoding/json"
	"strings"

	"github.com/jmoiron/sqlx"
	"github.com/leothevan2444/moji/internal/film"
)

type Actor struct{ Endpoint, ID, LocalID, Name string }
type Film struct {
	Endpoint      string `db:"endpoint"`
	SceneID       string `db:"scene_id"`
	Code          string `db:"code"`
	Title         string `db:"title"`
	Date          string `db:"date"`
	Image         string `db:"image"`
	Names         string `db:"names"`
	TaskID        string `db:"task_id"`
	ReviewKey     string `db:"review_key"`
	ReviewStatus  string `db:"review_status"`
	UpcomingKey   string `db:"upcoming_key"`
	UpcomingState string `db:"upcoming_state"`
}

func (f Film) Identity() film.Snapshot {
	return film.Snapshot{Endpoint: f.Endpoint, SceneID: f.SceneID}
}
func (f Film) Performers() []string {
	var names []string
	_ = json.Unmarshal([]byte(f.Names), &names)
	if names == nil {
		names = []string{}
	}
	return names
}

type Page struct {
	Items []Film
	Total int
}
type Reader struct{ DB *sqlx.DB }

// Metadata is selected once per identity, while lifecycle links remain separate.
// Reviews and upcoming entries are not treated as tasks or library membership.
const filmsCTE = `WITH records AS (
 SELECT json_extract(film_json,'$.Endpoint') endpoint,json_extract(film_json,'$.SceneID') scene_id,
 code,COALESCE(json_extract(film_json,'$.Title'),'') title,COALESCE(json_extract(film_json,'$.Date'),'') date,
 COALESCE(json_extract(film_json,'$.ImageURL'),'') image,
 COALESCE((SELECT json_group_array(json_extract(value,'$.Name')) FROM json_each(film_json,'$.Performers')),'[]') names,
 id task_id,'' review_key,'' review_status,'' upcoming_key,'' upcoming_state,1 priority
 FROM tasks WHERE film_json IS NOT NULL
 UNION ALL
 SELECT source_endpoint,source_scene_id,COALESCE(json_extract(snapshot_json,'$.Code'),''),
 COALESCE(json_extract(snapshot_json,'$.Title'),''),COALESCE(json_extract(snapshot_json,'$.Date'),''),
 COALESCE(json_extract(snapshot_json,'$.ImageURL'),''),COALESCE(json_extract(snapshot_json,'$.PerformerNames'),'[]'),
 '',release_key,status,'','',2 FROM subscription_release_reviews WHERE status!='RESOLVED'
 UNION ALL
 SELECT json_extract(record_json,'$.Endpoint'),json_extract(record_json,'$.Release.SceneID'),code,title,release_date,
 COALESCE(json_extract(record_json,'$.Release.ImageURL'),''),COALESCE(json_extract(record_json,'$.Release.PerformerNames'),'[]'),
 '','','',release_key,state,3 FROM subscription_upcoming_releases WHERE state!='HANDED_OFF'
), ranked AS (
 SELECT *,row_number() OVER(PARTITION BY endpoint,scene_id ORDER BY priority) position FROM records
 WHERE endpoint!='' AND scene_id!=''
), films AS (
 SELECT r.endpoint,r.scene_id,r.code,r.title,r.date,r.image,r.names,
 COALESCE((SELECT max(task_id) FROM ranked x WHERE x.endpoint=r.endpoint AND x.scene_id=r.scene_id),'') task_id,
 COALESCE((SELECT max(review_key) FROM ranked x WHERE x.endpoint=r.endpoint AND x.scene_id=r.scene_id),'') review_key,
 COALESCE((SELECT max(review_status) FROM ranked x WHERE x.endpoint=r.endpoint AND x.scene_id=r.scene_id),'') review_status,
 COALESCE((SELECT max(upcoming_key) FROM ranked x WHERE x.endpoint=r.endpoint AND x.scene_id=r.scene_id),'') upcoming_key,
 COALESCE((SELECT max(upcoming_state) FROM ranked x WHERE x.endpoint=r.endpoint AND x.scene_id=r.scene_id),'') upcoming_state
 FROM ranked r WHERE position=1
)`

func actorJSON(actors []Actor) string { b, _ := json.Marshal(actors); return string(b) }

const actorTaskMatch = `EXISTS(SELECT 1 FROM json_each(t.film_json,'$.Performers') p JOIN json_each(?) a
 ON (json_extract(a.value,'$.Endpoint')=json_extract(t.film_json,'$.Endpoint') AND json_extract(a.value,'$.ID')=json_extract(p.value,'$.ID'))
 OR lower(json_extract(a.value,'$.Name'))=lower(json_extract(p.value,'$.Name')))`

func (r *Reader) Films(ctx context.Context, q string, actors []Actor, page, size int) (Page, error) {
	where := ` WHERE EXISTS(SELECT 1 FROM ranked x WHERE x.endpoint=films.endpoint AND x.scene_id=films.scene_id AND instr(lower(x.code||' '||x.title||' '||x.names),lower(?))>0) OR task_id IN
 (SELECT t.id FROM tasks t WHERE ` + actorTaskMatch + `)
 OR review_key IN (SELECT p.release_key FROM subscription_review_performers p JOIN json_each(?) a ON p.performer_id=json_extract(a.value,'$.LocalID'))
 OR upcoming_key IN (SELECT p.release_key FROM subscription_upcoming_performers p JOIN json_each(?) a ON p.performer_id=json_extract(a.value,'$.LocalID'))`
	args := []any{q, actorJSON(actors), actorJSON(actors), actorJSON(actors)}
	var out Page
	out.Items = []Film{}
	if err := r.DB.GetContext(ctx, &out.Total, filmsCTE+` SELECT count(*) FROM films`+where, args...); err != nil {
		return out, err
	}
	args = append(args, q, q, size, (page-1)*size)
	err := r.DB.SelectContext(ctx, &out.Items, filmsCTE+` SELECT * FROM films`+where+`
 ORDER BY CASE WHEN lower(code)=lower(?) THEN 0 WHEN lower(title)=lower(?) THEN 1 ELSE 2 END,
 CASE WHEN review_status='PENDING' OR review_status='APPROVED' OR task_id!='' THEN 0 ELSE 1 END,code,endpoint,scene_id LIMIT ? OFFSET ?`, args...)
	return out, err
}
func (r *Reader) Lookup(ctx context.Context, keys []film.Snapshot) ([]Film, error) {
	out := []Film{}
	if len(keys) == 0 {
		return out, nil
	}
	b, _ := json.Marshal(keys)
	err := r.DB.SelectContext(ctx, &out, filmsCTE+` SELECT * FROM films f WHERE EXISTS(SELECT 1 FROM json_each(?) k WHERE json_extract(k.value,'$.Endpoint')=f.endpoint AND json_extract(k.value,'$.SceneID')=f.scene_id)`, string(b))
	return out, err
}

const taskSearchFrom = ` FROM tasks t LEFT JOIN task_downloads d ON d.task_id=t.id LEFT JOIN task_candidates c ON c.task_id=t.id`
const taskSearchPredicate = `instr(lower(t.id||' '||t.code||' '||t.stage||' '||t.stage_status||' '||COALESCE(t.stage_error_code,'')||' '||COALESCE(t.stage_error_message,'')||' '||COALESCE(d.torrent_hash,'')||' '||COALESCE(c.title,'')||' '||COALESCE(json_extract(t.film_json,'$.Title'),'')||' '||COALESCE((SELECT group_concat(json_extract(value,'$.Name'),' ') FROM json_each(t.film_json,'$.Performers')),'')),lower(?))>0 OR ` + actorTaskMatch

// IDs are ranked/paginated in SQLite; callers overlay only selected headers.

func (r *Reader) Tasks(ctx context.Context, q string, actors []Actor, page, size int) ([]string, int, error) {
	q = strings.TrimSpace(q)
	where := taskSearchFrom + ` WHERE ` + taskSearchPredicate
	args := []any{q, actorJSON(actors)}
	total := 0
	if err := r.DB.GetContext(ctx, &total, `SELECT count(*)`+where, args...); err != nil {
		return nil, 0, err
	}
	args = append(args, q, q, size, (page-1)*size)
	ids := []string{}
	err := r.DB.SelectContext(ctx, &ids, `SELECT t.id`+where+` ORDER BY CASE WHEN lower(t.code)=lower(?) OR lower(t.id)=lower(?) THEN 0 ELSE 1 END,CASE WHEN t.stage_status='BLOCKED' THEN 0 WHEN t.stage!='COMPLETED' THEN 1 ELSE 2 END,t.created_at DESC,t.id LIMIT ? OFFSET ?`, args...)
	return ids, total, err
}
