package config

import (
	"crypto/pbkdf2"
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/hex"
	"fmt"
	"net/url"
	"strings"
	"time"

	"gopkg.in/yaml.v3"
)

// AccessConfig is optional. API keys are usable only with account credentials.
// Passwords and API keys are stored as hashes and never returned by settings.
type AccessConfig struct {
	Username       string         `yaml:"username"`
	PasswordHash   string         `yaml:"password_hash"`
	APIKeys        []APIKeyConfig `yaml:"api_keys"`
	AllowedOrigins []string       `yaml:"allowed_origins"`
}

type APIKeyConfig struct {
	ID        string    `yaml:"id"`
	Name      string    `yaml:"name"`
	Hash      string    `yaml:"hash"`
	Hint      string    `yaml:"hint"`
	CreatedAt time.Time `yaml:"created_at"`
}

func (c *AccessConfig) UnmarshalYAML(node *yaml.Node) error {
	type plain AccessConfig
	var old struct {
		Hash string `yaml:"api_key_hash"`
	}
	if err := node.Decode(&old); err != nil {
		return err
	}
	if old.Hash != "" {
		return fmt.Errorf("single API key configuration is retired; back up and manually convert system.access.api_key_hash to api_keys before starting")
	}
	return node.Decode((*plain)(c))
}

func (c AccessConfig) Enabled() bool { return c.Username != "" && c.PasswordHash != "" }

func (c AccessConfig) Validate() error {
	if (c.Username == "") != (c.PasswordHash == "") {
		return fmt.Errorf("account username and password hash must be configured together")
	}
	if len(c.Username) > 128 || c.Username != strings.TrimSpace(c.Username) {
		return fmt.Errorf("invalid account username")
	}
	if c.PasswordHash != "" && !validPasswordHash(c.PasswordHash) {
		return fmt.Errorf("invalid account password hash")
	}
	if len(c.APIKeys) > 100 {
		return fmt.Errorf("at most 100 API keys are supported")
	}
	if len(c.APIKeys) > 0 && !c.Enabled() {
		return fmt.Errorf("API keys require account credentials")
	}
	ids, hashes := map[string]bool{}, map[string]bool{}
	for _, key := range c.APIKeys {
		if key.ID == "" || len(key.ID) > 128 || ids[key.ID] {
			return fmt.Errorf("invalid or duplicate API key ID")
		}
		ids[key.ID] = true
		if strings.TrimSpace(key.Name) != key.Name || len(key.Name) == 0 || len(key.Name) > 128 {
			return fmt.Errorf("API key name must contain 1 to 128 bytes")
		}
		value, err := hex.DecodeString(key.Hash)
		if err != nil || len(value) != 32 || hashes[key.Hash] {
			return fmt.Errorf("invalid or duplicate API key hash")
		}
		hashes[key.Hash] = true
		if len(key.Hint) > 80 || strings.ContainsAny(key.Hint, "\r\n") {
			return fmt.Errorf("invalid API key hint")
		}
	}
	if len(c.AllowedOrigins) > 100 {
		return fmt.Errorf("at most 100 allowed origins")
	}
	for _, origin := range c.AllowedOrigins {
		u, err := url.Parse(origin)
		if err != nil || (u.Scheme != "http" && u.Scheme != "https") || u.Hostname() == "" || u.User != nil || origin != u.Scheme+"://"+u.Host || strings.Contains(origin, "*") {
			return fmt.Errorf("allowed origin must be an HTTP(S) scheme, host and optional port")
		}
	}
	return nil
}

func HashPassword(password string) (string, error) {
	if len(password) < 8 || len(password) > 1024 {
		return "", fmt.Errorf("password must contain 8 to 1024 bytes")
	}
	salt := make([]byte, 16)
	if _, err := rand.Read(salt); err != nil {
		return "", err
	}
	key, err := pbkdf2.Key(sha256.New, password, salt, 600000, 32)
	if err != nil {
		return "", err
	}
	return "pbkdf2-sha256$600000$" + hex.EncodeToString(salt) + "$" + hex.EncodeToString(key), nil
}
func validPasswordHash(hash string) bool {
	p := strings.Split(hash, "$")
	if len(p) != 4 || p[0] != "pbkdf2-sha256" || p[1] != "600000" {
		return false
	}
	s, e := hex.DecodeString(p[2])
	k, e2 := hex.DecodeString(p[3])
	return e == nil && e2 == nil && len(s) == 16 && len(k) == 32
}
func CheckPassword(hash, password string) bool {
	if !validPasswordHash(hash) || len(password) > 1024 {
		return false
	}
	p := strings.Split(hash, "$")
	salt, _ := hex.DecodeString(p[2])
	expected, _ := hex.DecodeString(p[3])
	key, err := pbkdf2.Key(sha256.New, password, salt, 600000, 32)
	return err == nil && subtle.ConstantTimeCompare(expected, key) == 1
}
func HashAPIKey(key string) string {
	sum := sha256.Sum256([]byte(key))
	return hex.EncodeToString(sum[:])
}
