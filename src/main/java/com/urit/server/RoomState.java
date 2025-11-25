package com.urit.server;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;

import java.util.Collection;
import java.util.List;

public record RoomState(String roomCode, long tick, Collection<Player> players, String itId,
                       List<Obstacle> obstacles) {
    public ObjectNode toJson(ObjectMapper mapper) {
        ObjectNode root = mapper.createObjectNode();
        root.put("type", "state");
        root.put("room", roomCode);
        root.put("tick", tick);
        root.put("it", itId);
        ArrayNode arr = root.putArray("players");
        for (Player p : players) {
            ObjectNode node = arr.addObject();
            node.put("id", p.id());
            node.put("name", p.name());
            node.put("skin", p.skin());
            node.put("avatar", p.avatar());
            node.put("x", round2(p.x()));
            node.put("y", round2(p.y()));
            node.put("vx", round2(p.vx()));
            node.put("vy", round2(p.vy()));
            node.put("isIt", p.isIt());
        }
        ArrayNode obs = root.putArray("obstacles");
        for (Obstacle o : obstacles) {
            ObjectNode node = obs.addObject();
            node.put("x", o.x());
            node.put("y", o.y());
            node.put("w", o.w());
            node.put("h", o.h());
            node.put("type", o.type());
            node.put("color", o.color());
        }
        return root;
    }

    private double round2(double value) {
        return Math.round(value * 100.0) / 100.0;
    }
}
