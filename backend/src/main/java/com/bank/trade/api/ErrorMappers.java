package com.bank.trade.api;

import jakarta.persistence.OptimisticLockException;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import org.jboss.resteasy.reactive.server.ServerExceptionMapper;
import java.util.Map;

public class ErrorMappers {
    @ServerExceptionMapper
    public Response business(BusinessException e) {
        return Response.status(e.status()).type(MediaType.APPLICATION_JSON).entity(Map.of("message", e.getMessage())).build();
    }

    @ServerExceptionMapper
    public Response optimistic(OptimisticLockException e) {
        return Response.status(409).type(MediaType.APPLICATION_JSON)
                .entity(Map.of("message", "Someone else changed this request a moment ago. Reload it and try again.")).build();
    }
}
