package de.servicehealth.epa4all.server.frontend;

import io.vertx.ext.web.Router;
import io.vertx.ext.web.handler.StaticHandler;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.enterprise.event.Observes;

/**
 * Serves the UI5 frontend (rest-server/frontend, filled by the frontend module) under /frontend/.
 */
@ApplicationScoped
public class StaticResourceHandler {

    void setupRoutes(@Observes Router router) {
        router.route("/frontend/*").handler(
            StaticHandler.create("frontend").setIndexPage("index.html").setMaxAgeSeconds(0)
        );
    }
}