package com.urit.server;

import com.fasterxml.jackson.databind.ObjectMapper;

import java.util.ArrayList;
import java.util.Collections;
import java.util.Iterator;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;
import java.util.logging.Logger;
import java.security.SecureRandom;

public class Room {
    private static final Logger log = Logger.getLogger(Room.class.getName());
    private static final double SPEED = 5.0; // units per second
    private static final double TICK_SECONDS = 1.0 / 20.0;
    private static final double WIDTH = 20.0;
    private static final double HEIGHT = 12.0;
    private static final long TIMEOUT_MS = 12_000;
    private static final SecureRandom RAND = new SecureRandom();
    private static final String[][] OBSTACLE_PALETTES = {
            {"bush", "#32c96a"},   // bright green
            {"crate", "#e9d3a6"}   // beige
    };

    private final String code;
    private final ObjectMapper mapper;
    private final Map<String, Player> players = new ConcurrentHashMap<>();
    private final Map<String, GameSession> sessions = new ConcurrentHashMap<>();
    private final Map<String, PlayerInput> latestInput = new ConcurrentHashMap<>();
    private final ScheduledExecutorService loop = Executors.newSingleThreadScheduledExecutor();
    private final List<Obstacle> obstacles = generateObstacles();
    private volatile long tick = 0L;
    private volatile long nextTagAllowedMs = 0L;

    public Room(String code, ObjectMapper mapper) {
        this.code = code;
        this.mapper = mapper;
        loop.scheduleAtFixedRate(this::tick, 50, 50, TimeUnit.MILLISECONDS);
    }

    public String code() { return code; }

    public Player addPlayer(String name, String skin, String avatar) {
        String id = UUID.randomUUID().toString();
        Player player;
        int attempts = 0;
        double sx, sy;
        do {
            sx = randomSpawnX();
            sy = randomSpawnY();
            attempts++;
        } while (collides(sx, sy) && attempts < 20);
        player = new Player(id, name, skin, avatar, sx, sy);
        if (players.isEmpty()) {
            player.setIt(true);
            nextTagAllowedMs = System.currentTimeMillis() + 3000;
        }
        players.put(id, player);
        log.info(() -> "Player " + name + " joined room " + code);
        return player;
    }

    public void attachSession(String playerId, GameSession session) {
        sessions.put(playerId, session);
    }

    public void registerInput(String playerId, PlayerInput input) {
        latestInput.put(playerId, input);
        Player p = players.get(playerId);
        if (p != null) {
            p.setLastSeenMs(System.currentTimeMillis());
        }
    }

    private void tick() {
        try {
            tick++;
            long now = System.currentTimeMillis();
            updatePhysics(now);
            pruneInactive(now);
            ensureItAssigned();
            broadcast();
        } catch (Exception e) {
            log.warning("Tick error: " + e.getMessage());
        }
    }

    private void updatePhysics(long now) {
        for (Map.Entry<String, PlayerInput> entry : latestInput.entrySet()) {
            Player p = players.get(entry.getKey());
            if (p == null) continue;
            PlayerInput input = entry.getValue();
            double vx = 0;
            double vy = 0;
            if (input.up()) vy -= SPEED;
            if (input.down()) vy += SPEED;
            if (input.left()) vx -= SPEED;
            if (input.right()) vx += SPEED;
            p.setVelocity(vx, vy);
        }

        for (Player p : players.values()) {
            double oldX = p.x();
            double oldY = p.y();
            double nx = clamp(p.x() + p.vx() * TICK_SECONDS, 0, WIDTH);
            double ny = clamp(p.y() + p.vy() * TICK_SECONDS, 0, HEIGHT);
            if (collides(nx, ny)) {
                p.setPosition(oldX, oldY);
            } else {
                p.setPosition(nx, ny);
            }
        }

        // tagging: if "it" overlaps another
        Player it = currentIt();
        if (it != null) {
            if (now < nextTagAllowedMs) {
                return; // cooldown in effect
            }
            for (Player p : players.values()) {
                if (p == it) continue;
                double dist2 = distance2(it, p);
                if (dist2 < 0.25) {
                    it.setIt(false);
                    p.setIt(true);
                    nextTagAllowedMs = now + 3000;
                    break;
                }
            }
        }
    }

    private void pruneInactive(long now) {
        ArrayList<String> toRemove = new ArrayList<>();
        for (Player p : players.values()) {
            if (now - p.lastSeenMs() > TIMEOUT_MS) {
                toRemove.add(p.id());
            }
        }
        for (String id : toRemove) {
            removePlayer(id);
        }
    }

    public void removePlayer(String playerId) {
        players.remove(playerId);
        latestInput.remove(playerId);
        sessions.remove(playerId);
    }

    private void ensureItAssigned() {
        Player it = currentIt();
        if (it != null) return;
        Iterator<Player> iterator = players.values().iterator();
        if (iterator.hasNext()) {
            Player p = iterator.next();
            p.setIt(true);
            nextTagAllowedMs = System.currentTimeMillis() + 3000;
        }
    }

    private void broadcast() {
        RoomState state = new RoomState(code, tick, players.values(), currentItId(), obstacles);
        for (Map.Entry<String, GameSession> entry : sessions.entrySet()) {
            entry.getValue().sendState(state);
        }
    }

    private Player currentIt() {
        for (Player p : players.values()) {
            if (p.isIt()) return p;
        }
        return null;
    }

    public String currentItId() {
        Player it = currentIt();
        return it == null ? null : it.id();
    }

    public List<Obstacle> obstacles() {
        return Collections.unmodifiableList(obstacles);
    }

    private double clamp(double value, double min, double max) {
        return Math.max(min, Math.min(max, value));
    }

    private double distance2(Player a, Player b) {
        double dx = a.x() - b.x();
        double dy = a.y() - b.y();
        return dx * dx + dy * dy;
    }

    private double randomSpawnX() { return Math.random() * WIDTH; }
    private double randomSpawnY() { return Math.random() * HEIGHT; }

    public boolean isEmpty() { return players.isEmpty(); }

    public void shutdown() {
        loop.shutdownNow();
    }

    private boolean collides(double x, double y) {
        for (Obstacle o : obstacles) {
            if (o.contains(x, y)) {
                return true;
            }
        }
        return false;
    }

    private List<Obstacle> generateObstacles() {
        // single shared map layout (5 obstacles: 2 bushes, 3 crates)
        List<Obstacle> obs = new ArrayList<>();
        obs.add(new Obstacle(3.0, 2.0, 2.0, 1.6, OBSTACLE_PALETTES[0][0], OBSTACLE_PALETTES[0][1])); // bush
        obs.add(new Obstacle(14.0, 1.8, 2.2, 1.6, OBSTACLE_PALETTES[0][0], OBSTACLE_PALETTES[0][1])); // bush
        obs.add(new Obstacle(7.0, 5.0, 2.2, 2.2, OBSTACLE_PALETTES[1][0], OBSTACLE_PALETTES[1][1]));  // crate
        obs.add(new Obstacle(2.0, 8.5, 3.0, 1.4, OBSTACLE_PALETTES[1][0], OBSTACLE_PALETTES[1][1]));  // crate
        obs.add(new Obstacle(12.5, 8.0, 2.5, 2.0, OBSTACLE_PALETTES[1][0], OBSTACLE_PALETTES[1][1])); // crate
        return obs;
    }
}
