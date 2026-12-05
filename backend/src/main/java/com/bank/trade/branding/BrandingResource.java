package com.bank.trade.branding;

import jakarta.inject.Inject;
import jakarta.ws.rs.*;
import jakarta.ws.rs.core.CacheControl;
import jakarta.ws.rs.core.EntityTag;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Request;
import jakarta.ws.rs.core.Response;
import java.util.List;
import java.util.Map;

/**
 * The theme the Angular app applies at start-up. Public (the sign-in screen is branded too) and cacheable.
 * {@code /api/branding/clock} gives the app the server's time: every rate countdown runs on server time, not the PC's.
 */
@Path("/api/branding")
public class BrandingResource {
    @Inject BrandingService branding;

    @GET
    @Produces(MediaType.APPLICATION_JSON)
    public Response get(@jakarta.ws.rs.core.Context Request request) {
        EntityTag tag = new EntityTag(branding.etag());
        CacheControl cc = new CacheControl();
        cc.setMaxAge(300);
        var notModified = request.evaluatePreconditions(tag);
        if (notModified != null) return notModified.cacheControl(cc).build();
        return Response.ok(branding.current()).tag(tag).cacheControl(cc).build();
    }

    @GET
    @Path("/clock")
    @Produces(MediaType.APPLICATION_JSON)
    public Response clock() {
        CacheControl cc = new CacheControl();
        cc.setNoStore(true);
        return Response.ok(Map.of("now", System.currentTimeMillis())).cacheControl(cc).build();
    }

    @GET
    @Path("/assets/{name}")
    public Response asset(@PathParam("name") String name) {
        byte[] bytes = branding.asset(name).orElseThrow(NotFoundException::new);
        CacheControl cc = new CacheControl();
        cc.setMaxAge(3600);
        return Response.ok(bytes).type(type(name)).cacheControl(cc).header("X-Content-Type-Options", "nosniff")
                .header("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'; sandbox").build();
    }

    /** Checks a candidate theme against the readability rules without applying it, so a bank can test its file first. */
    @POST
    @Path("/check")
    @Consumes(MediaType.APPLICATION_JSON)
    @Produces(MediaType.APPLICATION_JSON)
    public Map<String, Object> check(Branding candidate) {
        List<String> problems = BrandingValidator.problems(candidate);
        return Map.of("accepted", problems.isEmpty(), "problems", problems);
    }

    private static String type(String name) {
        String n = name.toLowerCase();
        if (n.endsWith(".svg")) return "image/svg+xml";
        if (n.endsWith(".png")) return "image/png";
        if (n.endsWith(".jpg") || n.endsWith(".jpeg")) return "image/jpeg";
        if (n.endsWith(".webp")) return "image/webp";
        if (n.endsWith(".ico")) return "image/x-icon";
        return MediaType.APPLICATION_OCTET_STREAM;
    }
}
