package com.bank.trade.api;

import io.quarkus.vertx.web.RouteFilter;
import io.vertx.ext.web.RoutingContext;

/** Serves the Angular single-page app: unknown non-API paths without a file extension get index.html. */
public class SpaRoutes {
    @RouteFilter(100)
    void spa(RoutingContext rc) {
        String path = rc.normalizedPath();
        if (!path.equals("/") && !path.startsWith("/api") && !path.startsWith("/q/") && !path.substring(path.lastIndexOf('/') + 1).contains(".")) {
            rc.reroute("/");
            return;
        }
        rc.next();
    }
}
