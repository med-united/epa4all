# Best practice: secure configuration

epa4all gives access to patient data and uses the SMC-B of the institution. By default, port 8090 (REST API, WebDAV and
frontend) does not authenticate its clients: everyone who can reach the port can use it.

1. [Run epa4all only in a secure network](#1-run-epa4all-only-in-a-secure-network)
2. [Bind to local interfaces](#2-bind-to-local-interfaces)
3. [Protect open ports with a firewall](#3-protect-open-ports-with-a-firewall)
4. [Authenticate the clients](#4-authenticate-the-clients)

## 1. Run epa4all only in a secure network

- Run epa4all only in a network in which all devices are known and managed, best in a separate segment together with the
  practice management system and the Konnektor.
- Never make epa4all reachable from the internet, a guest Wi-Fi or a network with private devices. Do not set up port
  forwarding to it. Use a VPN for remote access.

## 2. Bind to local interfaces

If the practice management system runs on the same machine, port 8090 should be reachable only locally.

**Docker:** publish the port on the loopback interface. `production_deployment/install.sh` publishes it on all
interfaces, so change the line there:

```bash
--publish 127.0.0.1:8090:8090
```

Do not set `quarkus.http.host` to `127.0.0.1` in the container, the port could not be published then.

**Debian package:** run `sudo systemctl edit epa4all`, add the following lines and restart the service.

```ini
[Service]
Environment=QUARKUS_HTTP_HOST=127.0.0.1
```

This also applies to the HTTPS port 8443.

Check the result with `sudo ss -tlnp`. The port must be shown with `127.0.0.1`, not with `0.0.0.0` or `*`.

## 3. Protect open ports with a firewall

If other machines need access, protect epa4all with a firewall that allows only the required systems:

| Port | Purpose | Allow access from |
|---|---|---|
| 8090/tcp | REST API, WebDAV and frontend, without authentication by default | practice management system |
| 8443/tcp | The same with mutual TLS, if enabled | practice management system |
| 8588/tcp and following | Events of the Konnektor (CETP), one port per configured workplace | Konnektor |
| 20001/tcp | Metrics | monitoring system, otherwise nobody |
| 3102/tcp | Promtail, only with `GRAFANA_LOGGING_ENABLED=true` | nobody |

Example for the Debian package with `ufw`. `192.168.178.10` is the practice management system, `192.168.178.42` the
Konnektor. Allow SSH first if you administer the machine remotely.

```bash
sudo ufw default deny incoming
sudo ufw allow from 192.168.178.10 to any port 8090 proto tcp
sudo ufw allow from 192.168.178.42 to any port 8588 proto tcp
sudo ufw enable
```

**Docker:** ports that are published by Docker bypass the rules of `ufw`. Use a firewall in front of the machine, or the
chain `DOCKER-USER`. Replace `eth0` with the network interface of the machine, and make the rule persistent:

```bash
sudo iptables -I DOCKER-USER -i eth0 -p tcp ! -s 192.168.178.10 \
  -m conntrack --ctorigdstport 8090 --ctdir ORIGINAL -j DROP
```

Test from a machine that must not have access. This call has to fail:

```bash
curl --max-time 5 http://<host>:8090/
```

## 4. Authenticate the clients

These checks complement a secure network and a firewall, they do not replace them.

- **Mutual TLS** (`feature.mutual.tls.enabled=true` and the profile `mTLS-docker` or `mTLS`): clients need a certificate
  for port 8443. Replace the supplied key store and trust store with your own. Port 8090 stays open next to 8443, so
  disable it with `QUARKUS_HTTP_INSECURE_REQUESTS=disabled` or block it with the firewall.
- **PoPP filter** (`POPP_AUTHORIZATION_FILTER_ENABLED=true`): requests with a patient parameter (`x-insurantid`, `kvnr`,
  `subject`) need a PoPP token in the `popp` header. The token has to be signed by the PoPP service and issued for this
  patient and for the Telematik-ID of the institution. Requests without a patient parameter, e.g. `/webdav`, are not
  covered.

Settings of the PoPP filter:

| Property | Environment variable | Default |
|---|---|---|
| `popp.service.url` | `POPP_SERVICE_URL` | `https://popp.prod.poppservice.de` with the profile `PU`, otherwise `https://popp.ref.poppservice.de` |
| `popp.token.max-age.sec` | `POPP_TOKEN_MAX_AGE_SEC` | `86400` (one day) |

The filter loads the keys of the PoPP service from `popp.service.url`, so the server needs HTTPS access to this host.
Without valid keys, requests with a patient parameter are rejected with 401. Loaded keys are used for 24 hours at most.

epa4all logs a warning at startup if neither check is enabled.
