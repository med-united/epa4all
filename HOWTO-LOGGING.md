# How to configure logging in epa4all

## TL;DR

epa4all logs at `INFO` by default (`quarkus.log.level=INFO`). Most of the
volume comes from the **SOAP message logging of Apache CXF**. It is switched on
with `quarkus.cxf.logging.enabled-for=both` and writes every SOAP request and
response to the Konnektor and the ePA, pretty-printed and at level `INFO`.

For normal operation, switch it off:

```properties
quarkus.log.level=INFO
quarkus.cxf.logging.enabled-for=none
```

On a Debian installation, set these values as environment variables in a
systemd drop-in, **not** in `/opt/epa4all/config/application.properties`
(see [Why not edit application.properties?](#why-not-edit-applicationproperties)).

## Recommended settings

### Variant 1: INFO for normal operation (recommended)

| Property | Environment variable | Value |
|---|---|---|
| `quarkus.log.level` | `QUARKUS_LOG_LEVEL` | `INFO` |
| `quarkus.cxf.logging.enabled-for` | `QUARKUS_CXF_LOGGING_ENABLED_FOR` | `none` |

You still see startup messages, connection state (Konnektor, VAU, IDP) and the
processing of uploads and downloads, which helps with troubleshooting.

### Variant 2: warnings and errors only

| Property | Environment variable | Value |
|---|---|---|
| `quarkus.log.level` | `QUARKUS_LOG_LEVEL` | `WARN` |
| `quarkus.log.category."io.smallrye.config".level` | `QUARKUS_LOG_CATEGORY__IO_SMALLRYE_CONFIG__LEVEL` | `WARN` |
| `quarkus.cxf.logging.enabled-for` | `QUARKUS_CXF_LOGGING_ENABLED_FOR` | `none` |

This gives the smallest log. The informational messages that help with
troubleshooting are no longer written.

### Troubleshooting: full SOAP traffic

To analyse a problem with the Konnektor or the ePA, switch the message logging
back on for a while:

| Property | Environment variable | Value |
|---|---|---|
| `quarkus.cxf.logging.enabled-for` | `QUARKUS_CXF_LOGGING_ENABLED_FOR` | `both` (or `clients`) |

> **Warning:** SOAP messages contain personal and medical data, for example
> insurance master data (VSD) and document metadata. Only enable it as long as
> needed, then switch it off again and delete the log files you no longer need.

## Debian package (systemd)

1. Open a drop-in for the service:

   ```bash
   sudo systemctl edit epa4all
   ```

2. Add the variables for the variant you want, for example variant 1:

   ```ini
   [Service]
   Environment=QUARKUS_LOG_LEVEL=INFO
   Environment=QUARKUS_CXF_LOGGING_ENABLED_FOR=none
   ```

3. Restart the service:

   ```bash
   sudo systemctl restart epa4all
   ```

4. Check that the variables are set:

   ```bash
   systemctl show epa4all -p Environment
   ```

The drop-in is stored in `/etc/systemd/system/epa4all.service.d/override.conf`
and survives package updates.

## Docker

Pass the same environment variables to the container:

```bash
docker run ... \
  -e QUARKUS_LOG_LEVEL=INFO \
  -e QUARKUS_CXF_LOGGING_ENABLED_FOR=none \
  ...
```

or in `docker-compose.yml`:

```yaml
services:
  epa4all:
    environment:
      QUARKUS_LOG_LEVEL: INFO
      QUARKUS_CXF_LOGGING_ENABLED_FOR: none
```

## Why not edit application.properties?

The service reads its configuration from
`/opt/epa4all/config/application.properties` (`QUARKUS_CONFIG_LOCATIONS` in
`run.sh`). The Debian package does not mark this file as a configuration file,
so **every package update overwrites it** and your changes are lost.

Environment variables take precedence over `application.properties`. Setting
them in a systemd drop-in or in the container definition is therefore the
update-safe way.

## Where the logs go

| Target | Location | Notes |
|---|---|---|
| Log file | `/opt/epa4all/logs/quarkus.log` | Rotates at 10 MB (2 backups per day). Rotated files older than `LOG_RETENTION_DAYS` (default: 30) are deleted daily |
| Console / journal | `journalctl -u epa4all` | Same format as the log file |
| Grafana / Loki | via `promtail` | Only with `GRAFANA_LOGGING_ENABLED=true` (default: off). Records pass through `PublicLogFilter` |

Example: keep rotated log files for 7 days:

```ini
[Service]
Environment=LOG_RETENTION_DAYS=7
```

## Setting the level for a single package

Every log category can be set at runtime with an environment variable. Replace
the dots in the category name with `_`, put `__` around a quoted name, and use
upper case:

```ini
[Service]
# quarkus.log.category."de.servicehealth".level=DEBUG
Environment=QUARKUS_LOG_CATEGORY__DE_SERVICEHEALTH__LEVEL=DEBUG
```

Quarkus removes log calls below the build-time minimum level (`DEBUG` by
default). `TRACE` therefore only works for the categories prepared for it in
`application.properties` (the JAX-WS HTTP transport classes).

## References

- Quarkus logging guide: https://quarkus.io/guides/logging
- Quarkus CXF message logging: https://docs.quarkiverse.io/quarkus-cxf/dev/user-guide/payload-logging.html
- Environment variable naming in Quarkus: https://quarkus.io/guides/config-reference#environment-variables
