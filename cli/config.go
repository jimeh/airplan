package cli

import (
	"encoding/json"
	"fmt"
	"io"
	"slices"
	"strconv"
	"text/tabwriter"
	"unicode"

	"github.com/jimeh/airplan/airplan"
	"github.com/spf13/cobra"
)

type configShowOptions struct {
	config rootOptions
	json   bool
}

type configProfilesOptions struct {
	config string
	json   bool
}

func newConfigCmd() *cobra.Command {
	cmd := &cobra.Command{
		Use:   "config",
		Short: "Inspect airplan configuration",
	}

	cmd.AddCommand(&cobra.Command{
		Use:   "schema",
		Short: "Print the config file JSON Schema",
		Args:  cobra.NoArgs,
		RunE: func(cmd *cobra.Command, args []string) error {
			out, err := airplan.ConfigSchema()
			if err != nil {
				return err
			}
			_, err = cmd.OutOrStdout().Write(out)
			return err
		},
	})
	cmd.AddCommand(newConfigShowCmd())
	cmd.AddCommand(newConfigProfilesCmd())

	return cmd
}

func newConfigProfilesCmd() *cobra.Command {
	opts := &configProfilesOptions{}
	cmd := &cobra.Command{
		Use:           "profiles",
		Short:         "List configured profiles",
		Args:          cobra.NoArgs,
		SilenceUsage:  true,
		SilenceErrors: true,
		RunE: func(cmd *cobra.Command, args []string) error {
			return runConfigProfiles(cmd, opts)
		},
	}
	cmd.Flags().StringVar(&opts.config, "config", "",
		"config file path (default: XDG config dir)")
	cmd.Flags().BoolVarP(&opts.json, "json", "j", false,
		"print structured JSON instead of a table")
	return cmd
}

func runConfigProfiles(
	cmd *cobra.Command,
	opts *configProfilesOptions,
) error {
	result, err := airplan.ListConfigProfiles(airplan.ConfigProfilesOptions{
		Path: opts.config,
	})
	if err != nil {
		return err
	}
	for _, warning := range result.Warnings {
		fmt.Fprintf(cmd.ErrOrStderr(), "airplan: warning: %s\n", warning)
	}
	if opts.json {
		return json.NewEncoder(cmd.OutOrStdout()).Encode(result.Profiles)
	}
	return printConfigProfiles(cmd.OutOrStdout(), result.Profiles)
}

func printConfigProfiles(w io.Writer, profiles []airplan.ConfigProfile) error {
	if len(profiles) == 0 {
		return nil
	}
	tw := tabwriter.NewWriter(w, 0, 0, 2, ' ', 0)
	if _, err := fmt.Fprintln(tw, "PROFILE\tDEFAULT"); err != nil {
		return err
	}
	for _, profile := range profiles {
		isDefault := "no"
		if profile.Default {
			isDefault = "yes"
		}
		if _, err := fmt.Fprintf(
			tw, "%s\t%s\n", configProfileTableName(profile.Name), isDefault,
		); err != nil {
			return err
		}
	}
	return tw.Flush()
}

func configProfileTableName(name string) string {
	if name == "" {
		return strconv.Quote(name)
	}
	for _, r := range name {
		if !unicode.IsGraphic(r) {
			return strconv.Quote(name)
		}
	}
	return name
}

func newConfigShowCmd() *cobra.Command {
	opts := &configShowOptions{}
	cmd := &cobra.Command{
		Use:           "show",
		Short:         "Show resolved configuration and its sources",
		Args:          cobra.NoArgs,
		SilenceUsage:  true,
		SilenceErrors: true,
		RunE: func(cmd *cobra.Command, args []string) error {
			return runConfigShow(cmd, opts)
		},
	}
	addConfigResolutionFlags(cmd.Flags(), &opts.config)
	cmd.Flags().BoolVarP(&opts.json, "json", "j", false,
		"print structured JSON instead of a table")
	return cmd
}

func runConfigShow(cmd *cobra.Command, opts *configShowOptions) error {
	resolution, err := airplan.ResolveConfig(airplan.ConfigOptions{
		Path:      opts.config.config,
		Profile:   opts.config.profile,
		Overrides: flagOverrides(cmd, &opts.config),
	})
	if err != nil {
		return err
	}
	for _, warning := range resolution.Config.Warnings {
		fmt.Fprintf(cmd.ErrOrStderr(), "airplan: warning: %s\n", warning)
	}
	if opts.json {
		return json.NewEncoder(cmd.OutOrStdout()).Encode(
			configShowJSONOutput(resolution),
		)
	}
	return printConfigShow(cmd.OutOrStdout(), resolution)
}

type configDisplayField struct {
	Name      string
	Value     any
	Set       bool
	Sensitive bool
	Source    *airplan.ConfigSource
}

func configDisplayFields(
	resolution *airplan.ConfigResolution,
) []configDisplayField {
	cfg := resolution.Config
	availableThemes := make([]string, 0, len(cfg.ThemeBundle.Catalog))
	for _, theme := range cfg.ThemeBundle.Catalog {
		availableThemes = append(availableThemes, theme.ID)
	}
	fields := []configDisplayField{
		{Name: "backend", Value: string(cfg.EffectiveBackend()), Set: true},
		{Name: "api_url", Value: cfg.APIURL, Set: cfg.APIURL != ""},
		{Name: "api_token", Set: cfg.APIToken != "", Sensitive: true},
		{Name: "endpoint", Value: cfg.Endpoint, Set: cfg.Endpoint != ""},
		{Name: "bucket", Value: cfg.Bucket, Set: cfg.Bucket != ""},
		{
			Name: "storage_dir", Value: cfg.StorageDir,
			Set: cfg.StorageDir != "",
		},
		{Name: "region", Value: cfg.Region, Set: cfg.Region != ""},
		{
			Name: "access_key_id", Set: cfg.AccessKeyID != "",
			Sensitive: true,
		},
		{
			Name: "secret_access_key", Set: cfg.SecretAccessKey != "",
			Sensitive: true,
		},
		{
			Name: "public_base_url", Value: cfg.PublicBaseURL,
			Set: cfg.PublicBaseURL != "",
		},
		{
			Name: "public_base_url_aliases", Value: cfg.PublicBaseURLAliases,
			Set: cfg.PublicBaseURLAliases != nil,
		},
		{Name: "key_prefix", Value: cfg.KeyPrefix, Set: cfg.KeyPrefix != ""},
		{Name: "template", Value: cfg.Template, Set: cfg.Template != ""},
		{
			Name: "collection_template", Value: cfg.CollectionTemplate,
			Set: cfg.CollectionTemplate != "",
		},
		{Name: "no_source", Value: cfg.NoSource, Set: true},
		{Name: "indexable", Value: cfg.Indexable, Set: true},
		{
			Name: "no_external_assets", Value: cfg.NoExternalAssets,
			Set: true,
		},
		{
			Name: "mermaid_url", Value: cfg.MermaidURL,
			Set: cfg.MermaidURL != "",
		},
		{Name: "light_theme", Value: cfg.LightTheme, Set: true},
		{Name: "dark_theme", Value: cfg.DarkTheme, Set: true},
		{Name: "theme", Value: cfg.Theme, Set: cfg.Theme != ""},
		{
			Name: "available_themes", Value: availableThemes, Set: true,
		},
		{Name: "repo", Value: cfg.Repository, Set: cfg.Repository != ""},
		{Name: "timeout", Value: cfg.Timeout.String(), Set: true},
	}
	for i := range fields {
		fields[i].Source = resolution.Fields[fields[i].Name].Source
	}
	// The local backend reports its storage directory as the bucket. The
	// bucket row then shows where storage_dir came from, rather than showing
	// a value next to a source that says the field was never set.
	if cfg.EffectiveBackend() == airplan.BackendLocal {
		for i := range fields {
			if fields[i].Name == "bucket" {
				fields[i].Source = resolution.Fields["storage_dir"].Source
			}
		}
	}
	if cfg.Theme != "" {
		themeSource := resolution.Fields["theme"].Source
		for i := range fields {
			switch fields[i].Name {
			case "light_theme", "dark_theme", "available_themes":
				fields[i].Source = themeSource
			}
		}
	} else if cfg.AvailableThemes != nil &&
		!slices.Equal(cfg.AvailableThemes, availableThemes) {
		inferred := &airplan.ConfigSource{
			Kind: airplan.ConfigSourceInferred,
			Name: "resolved available_themes catalog",
		}
		for i := range fields {
			if fields[i].Name == "available_themes" {
				fields[i].Source = inferred
				break
			}
		}
	}
	return fields
}

func printConfigShow(
	w io.Writer,
	resolution *airplan.ConfigResolution,
) error {
	tw := tabwriter.NewWriter(w, 0, 0, 2, ' ', 0)
	configPath := resolution.ConfigPath.Path
	if !resolution.ConfigPath.Exists {
		configPath += " (not found)"
	}
	if _, err := fmt.Fprintf(tw, "CONFIG FILE\t%s\t%s\n",
		configPath,
		formatConfigSource(&resolution.ConfigPath.Source)); err != nil {
		return err
	}
	profile := resolution.Profile.Name
	if profile == "" {
		profile = "<root>"
	}
	if _, err := fmt.Fprintf(tw, "PROFILE\t%s\t%s\n",
		profile, formatConfigSource(&resolution.Profile.Source)); err != nil {
		return err
	}
	credentialMode := configCredentialMode(resolution.Config)
	switch credentialMode {
	case "standard_aws_chain":
		credentialMode = "standard AWS credential chain"
	case "none":
		credentialMode = "none (local storage needs no credentials)"
	case "bearer_token":
		credentialMode = "Airplan bearer token"
	case "missing_bearer_token":
		credentialMode = "missing Airplan bearer token"
	case "partial":
		credentialMode = "partial explicit configuration"
	case "explicit":
		credentialMode = "explicit access keys"
	}
	if _, err := fmt.Fprintf(tw, "CREDENTIALS\t%s\n\n", credentialMode); err != nil {
		return err
	}
	if _, err := fmt.Fprintln(tw, "FIELD\tVALUE\tSOURCE"); err != nil {
		return err
	}
	for _, field := range configDisplayFields(resolution) {
		if _, err := fmt.Fprintf(tw, "%s\t%s\t%s\n",
			field.Name, configTableValue(field),
			formatConfigSource(field.Source)); err != nil {
			return err
		}
	}
	return tw.Flush()
}

func configTableValue(field configDisplayField) string {
	if !field.Set {
		return "<unset>"
	}
	if field.Sensitive {
		return "<set>"
	}
	switch value := field.Value.(type) {
	case bool:
		return strconv.FormatBool(value)
	case string:
		return value
	default:
		return fmt.Sprint(value)
	}
}

func formatConfigSource(source *airplan.ConfigSource) string {
	if source == nil {
		return "<unset>"
	}
	return source.Name
}

func configCredentialMode(cfg *airplan.Config) string {
	if cfg.EffectiveBackend() == airplan.BackendLocal {
		return "none"
	}
	if cfg.EffectiveBackend() == airplan.BackendAirplan {
		if cfg.APIToken != "" {
			return "bearer_token"
		}
		return "missing_bearer_token"
	}
	switch {
	case cfg.AccessKeyID == "" && cfg.SecretAccessKey == "":
		return "standard_aws_chain"
	case cfg.AccessKeyID == "" || cfg.SecretAccessKey == "":
		return "partial"
	default:
		return "explicit"
	}
}

type configShowJSON struct {
	ConfigFile     airplan.ConfigPathResolution   `json:"config_file"`
	Profile        configShowJSONProfile          `json:"profile"`
	CredentialMode string                         `json:"credential_mode"`
	Fields         map[string]configShowJSONField `json:"fields"`
}

type configShowJSONProfile struct {
	Name   *string              `json:"name"`
	Root   bool                 `json:"root"`
	Source airplan.ConfigSource `json:"source"`
}

type configShowJSONField struct {
	Value     any                   `json:"value"`
	Set       bool                  `json:"set"`
	Sensitive bool                  `json:"sensitive"`
	Source    *airplan.ConfigSource `json:"source"`
}

func configShowJSONOutput(resolution *airplan.ConfigResolution) configShowJSON {
	profile := configShowJSONProfile{
		Root: resolution.Profile.Name == "", Source: resolution.Profile.Source,
	}
	if resolution.Profile.Name != "" {
		name := resolution.Profile.Name
		profile.Name = &name
	}
	credentialMode := configCredentialMode(resolution.Config)
	fields := make(map[string]configShowJSONField)
	for _, field := range configDisplayFields(resolution) {
		value := field.Value
		if field.Sensitive || !field.Set {
			value = nil
		}
		fields[field.Name] = configShowJSONField{
			Value: value, Set: field.Set, Sensitive: field.Sensitive,
			Source: field.Source,
		}
	}
	return configShowJSON{
		ConfigFile: resolution.ConfigPath,
		Profile:    profile, CredentialMode: credentialMode, Fields: fields,
	}
}
