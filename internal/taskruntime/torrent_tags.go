package taskruntime

import "strings"

const ManagedTorrentTag = "moji"

func managedTorrentTags(tags string) string {
	values := []string{}
	seen := map[string]bool{}
	for _, tag := range append(strings.Split(tags, ","), ManagedTorrentTag) {
		tag = strings.TrimSpace(tag)
		if tag != "" && !seen[tag] {
			values = append(values, tag)
			seen[tag] = true
		}
	}
	return strings.Join(values, ",")
}

func HasManagedTorrentTag(tags string) bool {
	for _, tag := range strings.Split(tags, ",") {
		if strings.TrimSpace(tag) == ManagedTorrentTag {
			return true
		}
	}
	return false
}
