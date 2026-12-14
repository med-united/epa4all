# How to configure logging in epa4all

## TL;DR

epa4all logs at `INFO` by default (`quarkus.log.level=INFO`). The **message
logging of Apache CXF**, which writes every request and response to the Konnektor
and the ePA, is off by default since EPA-581. Its switch is the level of the log
category `org.apache.cxf.services`: `WARN` is off, `INFO` is on. In older releases
it was on and caused most of the log volume.

`quarkus.cxf.logging.enabled-for=none` does **not** switch it off, because most
clients add the logging in code.

In the Docker image only warnings and errors go to the console (`docker logs`).
The complete log is in `/opt/epa4all/logs/quarkus.log` inside the container.
**Always start the container with a size limit for the Docker log**, see
[Limit the Docker log](#limit-the-docker-log).

On a Debian installation, change logging settings as environment variables in a
systemd drop-in, **not** in `/opt/epa4all/config/application.properties`
(see [Why not edit application.properties?](#why-not-edit-applicationproperties)).

## Recommended settings

### Variant 1: INFO for normal operation (recommended)

| Property | Environment variable | Value |
|---|---|---|
| `quarkus.log.level` | `QUARKUS_LOG_LEVEL` | `INFO` |
| `quarkus.log.category."org.apache.cxf.services".level` | `QUARKUS_LOG_CATEGORY__ORG_APACHE_CXF_SERVICES__LEVEL` | `WARN` | (default)

You still see startup messages, connection state (Konnektor, VAU, IDP) and the
processing of uploads and downloads, which helps with troubleshooting.

### Variant 2: warnings and errors only

| Property | Environment variable | Value |
|---|---|---|
| `quarkus.log.level` | `QUARKUS_LOG_LEVEL` | `WARN` |
| `quarkus.log.category."io.smallrye.config".level` | `QUARKUS_LOG_CATEGORY__IO_SMALLRYE_CONFIG__LEVEL` | `WARN` |
| `quarkus.log.category."org.apache.cxf.services".level` | `QUARKUS_LOG_CATEGORY__ORG_APACHE_CXF_SERVICES__LEVEL` | `WARN` | (default)

This gives the smallest log. The informational messages that help with
troubleshooting are no longer written.

### Troubleshooting: full SOAP traffic

To analyse a problem with the Konnektor or the ePA, switch the message logging
back on for a while:

| Property | Environment variable | Value |
|---|---|---|
| `quarkus.log.category."org.apache.cxf.services".level` | `QUARKUS_LOG_CATEGORY__ORG_APACHE_CXF_SERVICES__LEVEL` | `INFO` |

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
   Environment=QUARKUS_LOG_CATEGORY__ORG_APACHE_CXF_SERVICES__LEVEL=WARN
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
  -e QUARKUS_LOG_CATEGORY__ORG_APACHE_CXF_SERVICES__LEVEL=WARN \
  ...
```

or in `docker-compose.yml`:

```yaml
services:
  epa4all:
    environment:
      QUARKUS_LOG_LEVEL: INFO
      QUARKUS_LOG_CATEGORY__ORG_APACHE_CXF_SERVICES__LEVEL: WARN
```

### Limit the Docker log

Docker stores everything the container writes to stdout and stderr on the host
in `/var/lib/docker/containers/<container-id>/<container-id>-json.log`. With the
default logging driver `json-file` this file **grows without limit**. epa4all
cannot rotate it, and an image cannot contain a limit for it: the limit is set
when the container is created.

Per container:

```bash
docker run --log-driver json-file --log-opt max-size=10m --log-opt max-file=3 ...
```

or in `docker-compose.yml`:

```yaml
services:
  epa4all:
    logging:
      driver: json-file
      options:
        max-size: "10m"
        max-file: "3"
```

or for all new containers of the host in `/etc/docker/daemon.json` (merge it with
existing settings, then restart the Docker daemon):

```json
{
  "log-driver": "json-file",
  "log-opts": { "max-size": "10m", "max-file": "3" }
}
```

The options only apply to containers **created** afterwards. Remove and recreate
an existing container; restarting it is not enough. Check the result with:

```bash
docker inspect -f '{{json .HostConfig.LogConfig}}' epa4all
```

If the disk is already full, empty the file instead of deleting it. Docker keeps
a deleted file open, so its space is only released when the container stops:

```bash
truncate -s 0 "$(docker inspect -f '{{.LogPath}}' epa4all)"
```

### Console output of the Docker image

The image sets `QUARKUS_LOG_CONSOLE_LEVEL=WARN`, so `docker logs` shows only
warnings and errors. Read the complete log with:

```bash
docker exec epa4all tail -f /opt/epa4all/logs/quarkus.log
```

To get everything in `docker logs` again, start the container with
`-e QUARKUS_LOG_CONSOLE_LEVEL=INFO`.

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
| Console / journal | `journalctl -u epa4all`, `docker logs epa4all` | Same format as the log file. In the Docker image only `WARN` and above |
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
