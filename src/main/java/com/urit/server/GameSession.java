package com.urit.server;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import io.undertow.websockets.core.WebSocketChannel;
import io.undertow.websockets.core.WebSockets;

import java.io.IOException;
import java.time.Instant;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.logging.Level;
import java.util.logging.Logger;

public class GameSession {
    private static final Logger log = Logger.getLogger(GameSession.class.getName());
    private final String id = UUID.randomUUID().toString();
    private final WebSocketChannel channel;
    private final RoomManager roomManager;
    private final ObjectMapper mapper;
    private volatile Room room;
    private volatile Player player;
    private final AtomicBoolean closed = new AtomicBoolean(false);

    public GameSession(WebSocketChannel channel, RoomManager roomManager, ObjectMapper mapper) {
        this.channel = channel;
        this.roomManager = roomManager;
        this.mapper = mapper;
    }

    public void onText(String payload) {
        try {
            JsonNode node = mapper.readTree(payload);
            String type = node.path("type").asText("");
            switch (type) {
                case "join" -> handleJoin(node);
                case "input" -> handleInput(node);
                case "ping" -> sendPong(node);
                default -> sendError("Unknown message type");
            }
        } catch (Exception e) {
            log.log(Level.WARNING, "Failed to parse message", e);
            sendError("Bad message format");
        }
    }

    private void handleJoin(JsonNode node) {
        if (room != null) {
            sendError("Already joined");
            return;
        }
        String name = node.path("name").asText("Player" + id.substring(0, 5));
        String code = node.path("room").asText("");
        String skin = node.path("skin").asText("aqua");
        String avatar = node.path("avatar").asText("scout");
        JoinResult result = roomManager.joinRoom(code, this, name, skin, avatar);
        if (result.room() == null || result.player() == null) {
            sendError("Failed to join room");
            return;
        }
        this.room = result.room();
        this.player = result.player();
        sendJoined(result.roomCode());
    }

    private void handleInput(JsonNode node) {
        if (player == null || room == null) {
            sendError("Join first");
            return;
        }
        boolean up = node.path("up").asBoolean(false);
        boolean down = node.path("down").asBoolean(false);
        boolean left = node.path("left").asBoolean(false);
        boolean right = node.path("right").asBoolean(false);
        int seq = node.path("seq").asInt(0);
        room.registerInput(player.id(), new PlayerInput(seq, up, down, left, right));
        player.setLastSeenMs(System.currentTimeMillis());
    }

    private void sendPong(JsonNode node) {
        ObjectNode reply = mapper.createObjectNode();
        reply.put("type", "pong");
        reply.put("ts", node.path("ts").asLong(System.currentTimeMillis()));
        reply.put("serverTs", Instant.now().toEpochMilli());
        sendJson(reply);
    }

    public void sendState(RoomState state) {
        sendJson(state.toJson(mapper));
    }

    private void sendJoined(String roomCode) {
        ObjectNode obj = mapper.createObjectNode();
        obj.put("type", "joined");
        obj.put("playerId", player.id());
        obj.put("room", roomCode);
        obj.put("it", room.currentItId());
        sendJson(obj);
    }

    public void sendError(String message) {
        ObjectNode obj = mapper.createObjectNode();
        obj.put("type", "error");
        obj.put("message", message);
        sendJson(obj);
    }

    private void sendJson(Object obj) {
        if (closed.get()) return;
        try {
            String text = (obj instanceof String s) ? s : mapper.writeValueAsString(obj);
            synchronized (channel) {
                WebSockets.sendText(text, channel, null);
            }
        } catch (IOException e) {
            log.log(Level.WARNING, "Failed to send", e);
        }
    }

    public void close(String reason) {
        if (!closed.compareAndSet(false, true)) return;
        if (room != null && player != null) {
            room.removePlayer(player.id());
        }
        try {
            channel.sendClose();
        } catch (Exception ignored) {
        }
        log.info("Session closed: " + reason);
    }
}
