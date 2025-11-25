package com.urit.server;

import java.util.concurrent.atomic.AtomicInteger;

public class Player {
    private static final AtomicInteger COUNTER = new AtomicInteger();
    private final String id;
    private final String name;
    private final String skin;
    private final String avatar;
    private double x;
    private double y;
    private double vx;
    private double vy;
    private volatile boolean isIt;
    private volatile long lastSeenMs = System.currentTimeMillis();

    public Player(String id, String name, String skin, String avatar, double x, double y) {
        this.id = id;
        this.name = name;
        this.skin = skin;
        this.avatar = avatar;
        this.x = x;
        this.y = y;
    }

    public static String nextName(String base) {
        return base + COUNTER.incrementAndGet();
    }

    public String id() { return id; }
    public String name() { return name; }
    public String skin() { return skin; }
    public String avatar() { return avatar; }
    public double x() { return x; }
    public double y() { return y; }
    public double vx() { return vx; }
    public double vy() { return vy; }
    public boolean isIt() { return isIt; }
    public long lastSeenMs() { return lastSeenMs; }

    public void setPosition(double x, double y) { this.x = x; this.y = y; }
    public void setVelocity(double vx, double vy) { this.vx = vx; this.vy = vy; }
    public void setIt(boolean value) { this.isIt = value; }
    public void setLastSeenMs(long ms) { this.lastSeenMs = ms; }
}
