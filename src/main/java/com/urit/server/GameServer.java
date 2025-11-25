package com.urit.server;

import com.fasterxml.jackson.databind.ObjectMapper;
import io.undertow.Handlers;
import io.undertow.Undertow;
import io.undertow.server.RoutingHandler;
import io.undertow.server.handlers.PathHandler;
import io.undertow.server.handlers.resource.ClassPathResourceManager;
import io.undertow.server.handlers.resource.ResourceHandler;
import io.undertow.websockets.WebSocketConnectionCallback;
import io.undertow.websockets.core.AbstractReceiveListener;
import io.undertow.websockets.core.BufferedTextMessage;
import io.undertow.websockets.core.WebSocketChannel;
import io.undertow.websockets.core.WebSockets;
import io.undertow.websockets.spi.WebSocketHttpExchange;

import java.io.IOException;
import java.util.logging.Logger;

public class GameServer {
    private static final Logger log = Logger.getLogger(GameServer.class.getName());
    private final int port;
    private final RoomManager roomManager;
    private final ObjectMapper mapper = new ObjectMapper();
    private Undertow server;

    public GameServer(int port) {
        this.port = port;
        this.roomManager = new RoomManager(mapper);
    }

    public void start() {
        ResourceHandler staticHandler = Handlers.resource(new ClassPathResourceManager(
                GameServer.class.getClassLoader(), "static"));
        staticHandler.setWelcomeFiles("index.html");

        RoutingHandler routes = Handlers.routing()
                .get("/health", exchange -> exchange.getResponseSender().send("ok"))
                .get("/", staticHandler)
                .get("/static/{path*}", staticHandler)
                .add("GET", "/ws", Handlers.websocket(websocketHandler()));

        PathHandler handler = Handlers.path(routes).addPrefixPath("/static", staticHandler);

        server = Undertow.builder()
                .addHttpListener(port, "0.0.0.0")
                .setHandler(handler)
                .build();

        server.start();
        log.info("Game server started on port " + port);
    }

    public void stop() {
        if (server != null) {
            server.stop();
            roomManager.shutdown();
            log.info("Game server stopped");
        }
    }

    private WebSocketConnectionCallback websocketHandler() {
        return new WebSocketConnectionCallback() {
            @Override
            public void onConnect(WebSocketHttpExchange exchange, WebSocketChannel channel) {
                GameSession session = new GameSession(channel, roomManager, mapper);
                channel.getReceiveSetter().set(new SessionReceiveListener(session));
                channel.resumeReceives();
            }
        };
    }

    private static class SessionReceiveListener extends AbstractReceiveListener {
        private final GameSession session;

        SessionReceiveListener(GameSession session) {
            this.session = session;
        }

        @Override
        protected void onClose(WebSocketChannel webSocketChannel, io.undertow.websockets.core.StreamSourceFrameChannel channel) throws IOException {
            session.close("client-closed");
            super.onClose(webSocketChannel, channel);
        }

        @Override
        protected void onFullTextMessage(WebSocketChannel channel, BufferedTextMessage message) throws IOException {
            session.onText(message.getData());
        }

        @Override
        protected void onError(WebSocketChannel channel, Throwable error) {
            session.close("error: " + error.getMessage());
        }
    }
}
