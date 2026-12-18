# epa4all Video

[![Medication list from the epa4all implementation](https://img.youtube.com/vi/fryBy0tj31k/0.jpg)](https://www.youtube.com/watch?v=fryBy0tj31k)

## Screenshots
![Patienten](doc/Screenshots/Patienten.png?raw=true "Patienten")
![Patient](doc/Screenshots/Patient.png?raw=true "Patient")
![Medikationsliste](doc/Screenshots/Medikationsliste.png?raw=true "Medikationsliste")
![Medikationsplan](doc/Screenshots/Medikationsplan.png?raw=true "Medikationsplan")
![Dokument](doc/Screenshots/Dokument.png?raw=true "Dokument")
![Medication KI](doc/Screenshots/Medication_KI.png?raw=true "Medication KI")


## Testing Status

| Test Case  | System | KVNR | Status |
|------------|--------|------|--------|
| Lookup Record | IBM  | X110486750 | Works |
| Lookup Record | RISE | X110485291 | Works |
| VAU | IBM  | X110486750 | Works |
| VAU | RISE | X110485291 | Works |
| OIDC Flow | IBM  | X110486750 | Works |
| OIDC Flow | RISE | X110485291 | Works |
| Entitlemenets (setEntitlementPs) | IBM  | X110486750 | Works |
| Entitlemenets (setEntitlementPs) | RISE | X110485291 | Works |
| XDS Service | IBM | X110486750 | Works |
| XDS Service (documentRepositoryRetrieveDocumentSet) | IBM | X110486750 | Works |
| XDS Service (documentRepositoryRetrieveDocumentSet) | RISE | X110485291 | Works |
| XDS Service (documentRepositoryProvideAndRegisterDocumentSetB) | IBM | X110486750 | Works  |
| XDS Service (documentRepositoryProvideAndRegisterDocumentSetB)  | RISE | X110485291 | Works |
| Medication PDF | IBM | X110486750 | Works |
| Medication HTML | IBM | X110486750 | Works |
| Fhir Raw | IBM | X110486750 | Works |
| Medication PDF | RISE | X110485291 | Works |
| Medication HTML | RISE | X110485291 | Works |
| Fhir Raw | RISE | X110485291 | Works |

## Description


This project uses Quarkus, the Supersonic Subatomic Java Framework.

If you want to learn more about Quarkus, please visit its website: <https://quarkus.io/>.

## Secure configuration

Run epa4all only in a secure network. See [BEST-PRACTICE-SECURITY-CONFIG.md](BEST-PRACTICE-SECURITY-CONFIG.md).

## Running the application in dev mode

You can run your application in dev mode that enables live coding using:

```shell script
git clone --recurse-submodules https://github.com/med-united/epa4all
cd epa4all
./mvnw -DskipTests -T1C clean install
cd rest-server
../mvnw quarkus:dev
```

Open http://localhost:8090/frontend/

## Running IT tests:

```shell script
./mvn clean verify -DskipIT=false
```

> **_NOTE:_**  Quarkus now ships with a Dev UI, which is available in dev mode only at <http://localhost:8080/q/dev/>.

## Packaging and running the application

The application can be packaged using:

```shell script
./mvnw package
```

It produces the `quarkus-run.jar` file in the `target/quarkus-app/` directory.
Be aware that it’s not an _über-jar_ as the dependencies are copied into the `target/quarkus-app/lib/` directory.

The application is now runnable using `java -jar target/quarkus-app/quarkus-run.jar`.

If you want to build an _über-jar_, execute the following command:

```shell script
./mvnw package -Dquarkus.package.jar.type=uber-jar
```

The application, packaged as an _über-jar_, is now runnable using `java -jar target/*-runner.jar`.

## Creating a native executable

You can create a native executable using:

```shell script
./mvnw package -Dnative
```

Or, if you don't have GraalVM installed, you can run the native executable build in a container using:

```shell script
./mvnw package -Dnative -Dquarkus.native.container-build=true
```

You can then execute your native executable with: `./target/epa-connector-1.0.0-SNAPSHOT-runner`

If you want to learn more about building native executables, please consult <https://quarkus.io/guides/maven-tooling>.

## Related Guides

- Quarkus CXF ([guide](https://quarkiverse.github.io/quarkiverse-docs/quarkus-cxf/dev/reference/extensions/quarkus-cxf.html)): Core capabilities for implementing SOAP clients and JAX-WS services
- Quarkus CXF WS-ReliableMessaging ([guide](https://quarkiverse.github.io/quarkiverse-docs/quarkus-cxf/dev/reference/extensions/quarkus-cxf-rt-ws-rm.html)): Consume and produce web services with Web Services Reliable Messaging (WS-ReliableMessaging, WSRM)
- Quarkus CXF WS-Security ([guide](https://quarkiverse.github.io/quarkiverse-docs/quarkus-cxf/dev/reference/extensions/quarkus-cxf-rt-ws-security.html)): Consume and produce web services with Web Services Security (WS-Security, WSS)
- Citrus ([guide](https://github.com/christophd/citrus-demo-quarkus)): Add Citrus support to your Quarkus tests. Citrus is an Open Source Java integration testing framework supporting a wide range of message protocols and data formats (Kafka, Http REST, JMS, TCP/IP, SOAP, FTP/SFTP, XML, Json, and more)
- Quarkus CXF Transports HTTP Async ([guide](https://quarkiverse.github.io/quarkiverse-docs/quarkus-cxf/dev/reference/extensions/quarkus-cxf-rt-transports-http-hc5.html)): Implement async SOAP Clients using Apache HttpComponents HttpClient 5

## WebDAV file server

- Patient documents are stored as plain files below `webdav.root.folder` (`/<telematikId>/<kvnr>/<category>/...`). The `webdav-jaxrs` based file server in `rest-server` (`de.servicehealth.epa4all.server.rest.fileserver`) serves this folder under `/webdav` (GET, PROPFIND with paging headers `X-Offset`, `X-Limit`, `X-Sort-By`, response header `X-Total-Count`). The additional WebDAV properties (firstname, lastname, birthday, validto, smcb, entryuuid, entries) are configured with the `webdav.prop.*` properties.
- Requests are limited to the files below `webdav.root.folder`, other paths are answered with 403. Build file paths from request values only with `de.servicehealth.folder.FolderPaths`.
- The former Jackrabbit/JCR repository under `/webdav2` including its full-text search was removed (EPA-576).

- Since the Undertow servlet container was added to the project, It has no longer been able to support the WebJars approach for the frontend module. Its import was removed from the REST server, and the frontend module with UI5-related JavaScript sources was extracted to the static folder. Thus, Quarkus now handles it using the Vert.x StaticHandler. Please check frontend/pom.xml; everything is now extracted to the `/rest-server/frontend` folder. We need to adapt this approach for Docker deployment.

## Publishing the Debian package

The Debian package is published to packages.service-health.de only by the GitHub Actions workflow
`.github/workflows/debian-package.yml`. Do not publish by hand, and never upload a local copy of the
repository to the package server.

The rules for publishing are described in the internal documentation.
