package com.urit.server;

import com.fasterxml.jackson.databind.ObjectMapper;

import java.security.SecureRandom;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;

public class RoomManager {
    private static final SecureRandom random = new SecureRandom();
    private final Map<String, Room> rooms = new ConcurrentHashMap<>();
    private final ObjectMapper mapper;
    private final ScheduledExecutorService sweeper = Executors.newSingleThreadScheduledExecutor();

    public RoomManager(ObjectMapper mapper) {
        this.mapper = mapper;
        sweeper.scheduleAtFixedRate(this::cleanup, 20, 20, TimeUnit.SECONDS);
    }

    public JoinResult joinRoom(String roomCode, GameSession session, String name, String skin, String avatar) {
        String code = sanitize(roomCode);
        Room room = (code == null) ? ensureRoom(makeCode()) : ensureRoom(code);
        Player player = room.addPlayer(name, skin, avatar);
        room.attachSession(player.id(), session);
        return new JoinResult(room, player, room.code());
    }

    private Room ensureRoom(String code) {
        return rooms.computeIfAbsent(code, c -> new Room(c, mapper));
    }

    private String makeCode() {
        String chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < 4; i++) {
            sb.append(chars.charAt(random.nextInt(chars.length())));
        }
        return sb.toString();
    }

    private String sanitize(String roomCode) {
        if (roomCode == null) return null;
        String trimmed = roomCode.trim().toUpperCase(Locale.ROOT);
        if (trimmed.isEmpty()) return null;
        String cleaned = trimmed.replaceAll("[^A-Z0-9]", "");
        if (cleaned.isEmpty()) return null;
        if (cleaned.length() > 4) {
            cleaned = cleaned.substring(0, 4);
        }
        return cleaned;
    }

    private void cleanup() {
        List<String> toRemove = new ArrayList<>();
        for (Map.Entry<String, Room> entry : rooms.entrySet()) {
            if (entry.getValue().isEmpty()) {
                toRemove.add(entry.getKey());
            }
        }
        toRemove.forEach(code -> {
            Room removed = rooms.remove(code);
            if (removed != null) {
                removed.shutdown();
            }
        });
    }

    public void shutdown() {
        sweeper.shutdownNow();
        rooms.values().forEach(Room::shutdown);
        rooms.clear();
    }
}
