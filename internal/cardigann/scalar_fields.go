package cardigann

import (
	"fmt"

	"gopkg.in/yaml.v3"
)

// ScalarFields retains mapping order for request inputs and category mappings.
// A loaded plan is immutable; runtime form overrides use separate formFields.
type ScalarField struct {
	Name  string
	Value Scalar
}

type ScalarFields []ScalarField

func unmarshalOrderedMap[V, E any](n *yaml.Node, kind string, makeEntry func(string, V) E) ([]E, error) {
	if n.Kind != yaml.MappingNode {
		return nil, fmt.Errorf("line %d: %s", n.Line, kind)
	}
	out := make([]E, 0, len(n.Content)/2)
	for i := 0; i < len(n.Content); i += 2 {
		var value V
		if err := n.Content[i+1].Decode(&value); err != nil {
			return nil, err
		}
		out = append(out, makeEntry(n.Content[i].Value, value))
	}
	return out, nil
}

func (f *ScalarFields) UnmarshalYAML(n *yaml.Node) error {
	entries, err := unmarshalOrderedMap(n, "expected scalar mapping", func(name string, value Scalar) ScalarField {
		return ScalarField{Name: name, Value: value}
	})
	if err != nil {
		return err
	}
	*f = entries
	return nil
}

func (f ScalarFields) Lookup(name string) (Scalar, bool) {
	for _, field := range f {
		if field.Name == name {
			return field.Value, true
		}
	}
	return "", false
}
