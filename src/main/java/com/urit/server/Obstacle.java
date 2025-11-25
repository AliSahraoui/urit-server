package com.urit.server;

public record Obstacle(double x, double y, double w, double h, String type, String color) {
    public boolean contains(double px, double py) {
        return px >= x && px <= x + w && py >= y && py <= y + h;
    }
}
