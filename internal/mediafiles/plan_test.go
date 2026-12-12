package mediafiles

import (
	"errors"
	"reflect"
	"testing"
)

func TestClassifyFourKindsAndContextualCode(t *testing.T) {
	files := []File{{Index: 0, Path: "hdd800.com@ssis-618-A.mp4"}, {Index: 1, Path: "gc_55.com@SSIS-618-B.mp4"}, {Index: 2, Path: "SSIS-618-A.en.srt"}, {Index: 3, Path: "广告.mp4"}, {Index: 4, Path: "sample.mp4"}, {Index: 5, Path: "screenshot.jpg"}, {Index: 6, Path: "mystery.mp4"}}
	plan := Classify("SSIS-618", files, true)
	kinds := []Kind{}
	for _, f := range plan.Files {
		kinds = append(kinds, f.Kind)
	}
	if !reflect.DeepEqual(kinds, []Kind{Main, Main, Subtitle, Discard, Discard, Discard, UnknownVideo}) {
		t.Fatalf("wrong classification: %+v", plan.Files)
	}
	if plan.Files[0].Part != 1 || plan.Files[1].Part != 2 {
		t.Fatalf("wrong part order: %+v", plan.Files)
	}
	if !errors.Is(plan.Validate(), ErrReview) {
		t.Fatal("unknown video must require review")
	}
	if err := plan.Select([]int{1, 0}); err != nil {
		t.Fatal(err)
	}
	videos := plan.Videos()
	if videos[0].Index != 1 || videos[1].Index != 0 {
		t.Fatal("manual ordering was lost")
	}
	if !plan.Files[2].Selected {
		t.Fatal("subtitles must be retained regardless of language")
	}
	disabled := Classify("SSIS-618", files, false)
	if disabled.Files[2].Selected {
		t.Fatal("subtitle switch was ignored")
	}
}
func TestTargetCodeDoesNotAdoptSimilarNumberOrPrefix(t *testing.T) {
	files := []File{{Index: 0, Path: "300MIUM-1437.mp4"}, {Index: 1, Path: "MIUM-1437.mp4"}, {Index: 2, Path: "300MIUM-1438.mp4"}, {Index: 3, Path: "300MIUM-1437A.mp4"}}
	p := Classify("300MIUM-1437", files, false)
	if p.Files[0].Kind != Main || p.Files[1].Kind != UnknownVideo || p.Files[2].Kind != UnknownVideo || p.Files[3].Kind != UnknownVideo {
		t.Fatalf("wrong target matching: %+v", p.Files)
	}
}
func TestPartsMustBeUnambiguousAndOrdered(t *testing.T) {
	for _, names := range [][]string{{"OFJE-329-1.mp4", "OFJE-329-3.mp4"}, {"OFJE-329.mp4", "OFJE-329.mkv"}, {"OFJE-329A.mp4", "OFJE-329A.mkv"}} {
		files := []File{}
		for i, name := range names {
			files = append(files, File{Index: i, Path: name})
		}
		p := Classify("OFJE-329", files, false)
		if !errors.Is(p.Validate(), ErrReview) {
			t.Fatalf("ambiguous files passed: %+v", p)
		}
	}
	p := Classify("OFJE-329", []File{{Index: 10, Path: "OFJE-329-10.mp4"}, {Index: 2, Path: "OFJE-329-2.mp4"}}, false)
	if p.Videos()[0].Index != 2 {
		t.Fatal("part order must be numeric")
	}
	if err := p.Select([]int{2, 2}); err == nil {
		t.Fatal("duplicate indices accepted")
	}
	if err := p.Select([]int{999}); err == nil {
		t.Fatal("unknown index accepted")
	}
}
func TestSubtitleTimeShift(t *testing.T) {
	text := "1\r\n00:00:01,250 --> 00:00:02,500\r\nHello\r\n"
	shifted, err := shiftSRT(text, 90500)
	if err != nil {
		t.Fatal(err)
	}
	if got := renumberSRT(shifted); got != "1\n00:01:31,750 --> 00:01:33,000\nHello\n" {
		t.Fatalf("wrong subtitle shift: %q", got)
	}
}

func TestClassifyDiscardsSmallUnmatchedVideosWhenMainValid(t *testing.T) {
	t.Run("single main discards small unmatched promo", func(t *testing.T) {
		files := []File{
			{Index: 0, Path: "SONE-617.mp4", Size: 2 << 30},
			{Index: 1, Path: "manko.fun.mp4", Size: 10 << 20},
		}
		p := Classify("SONE-617", files, false)
		if p.Files[1].Kind != Discard || p.Files[1].Selected || p.Files[1].Reason != "SMALL_UNMATCHED_VIDEO" {
			t.Fatalf("expected small unmatched video discarded, got %+v", p.Files[1])
		}
		if err := p.Validate(); err != nil {
			t.Fatalf("expected valid plan, got %v", err)
		}
	})

	t.Run("multi-part main discards small unmatched promo", func(t *testing.T) {
		files := []File{
			{Index: 0, Path: "SIVR-478-PART1.mp4", Size: 2800 << 20},
			{Index: 1, Path: "SIVR-478-PART2.mp4", Size: 3100 << 20},
			{Index: 2, Path: "社区最新情报.mp4", Size: 15 << 20},
		}
		p := Classify("SIVR-478", files, false)
		if p.Files[2].Kind != Discard || p.Files[2].Reason != "SMALL_UNMATCHED_VIDEO" {
			t.Fatalf("expected small promo discarded, got %+v", p.Files[2])
		}
		if err := p.Validate(); err != nil {
			t.Fatalf("expected valid multi-part plan, got %v", err)
		}
	})

	t.Run("guards boundaries and ambiguous packs", func(t *testing.T) {
		cases := []struct {
			name  string
			code  string
			files []File
			want  Kind
		}{
			{
				name:  "50 MiB or larger stays unknown",
				code:  "SONE-634",
				files: []File{{Index: 0, Path: "SONE-634.mp4", Size: 5 << 30}, {Index: 1, Path: "extra.mp4", Size: 50 << 20}},
				want:  UnknownVideo,
			},
			{
				name:  "5 percent or higher stays unknown",
				code:  "SONE-635",
				files: []File{{Index: 0, Path: "SONE-635.mp4", Size: 400 << 20}, {Index: 1, Path: "extra.mp4", Size: 20 << 20}},
				want:  UnknownVideo,
			},
			{
				name:  "main under 200 MiB disables filter",
				code:  "SONE-636",
				files: []File{{Index: 0, Path: "SONE-636.mp4", Size: 199 << 20}, {Index: 1, Path: "extra.mp4", Size: 2 << 20}},
				want:  UnknownVideo,
			},
			{
				name:  "zero size unknown stays unknown",
				code:  "SONE-637",
				files: []File{{Index: 0, Path: "SONE-637.mp4", Size: 2 << 30}, {Index: 1, Path: "extra.mp4", Size: 0}},
				want:  UnknownVideo,
			},
			{
				name:  "ambiguous main parts disable filter",
				code:  "DSOD-060",
				files: []File{{Index: 0, Path: "DSOD-060-AI.mp4", Size: 3 << 30}, {Index: 1, Path: "DSOD-060-GP.mp4", Size: 10 << 20}, {Index: 2, Path: "extra.mp4", Size: 12 << 20}},
				want:  UnknownVideo,
			},
		}
		for _, tc := range cases {
			t.Run(tc.name, func(t *testing.T) {
				p := Classify(tc.code, tc.files, false)
				last := p.Files[len(p.Files)-1]
				if last.Kind != tc.want {
					t.Fatalf("expected kind %s, got %+v", tc.want, last)
				}
				if !errors.Is(p.Validate(), ErrReview) {
					t.Fatalf("expected ErrReview, got %v", p.Validate())
				}
			})
		}
	})

	t.Run("collection pack discards promo but keeps other release", func(t *testing.T) {
		files := []File{
			{Index: 0, Path: "SIRO-5514.mp4", Size: 2800 << 20},
			{Index: 1, Path: "SIRO-5524.mp4", Size: 3000 << 20},
			{Index: 2, Path: "996gg.mp4", Size: 2 << 20},
		}
		p := Classify("SIRO-5514", files, false)
		if p.Files[1].Kind != UnknownVideo || p.Files[2].Kind != Discard || p.Files[2].Reason != "SMALL_UNMATCHED_VIDEO" {
			t.Fatalf("unexpected pack classification: %+v", p.Files)
		}
		if !errors.Is(p.Validate(), ErrReview) {
			t.Fatalf("expected ErrReview for pack with other release, got %v", p.Validate())
		}
	})
}

func TestClassifyRecognizesRMVBVideos(t *testing.T) {
	if !Video("SS-099A.rmvb") {
		t.Fatal("expected .rmvb recognized as video")
	}
	files := []File{
		{Index: 0, Path: "SS-099-A.rmvb", Size: 240 << 20},
		{Index: 1, Path: "SS-099B.rmvb", Size: 240 << 20},
	}
	p := Classify("SS-099", files, false)
	if p.Files[0].Kind != Main || p.Files[0].Part != 1 || p.Files[1].Kind != UnknownVideo {
		t.Fatalf("unexpected rmvb classification: %+v", p.Files)
	}
}
