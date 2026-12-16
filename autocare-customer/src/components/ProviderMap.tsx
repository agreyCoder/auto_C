import React, { useState } from "react";
import { Image, View, Text } from "react-native";
import { Icon, Tap, theme } from "./design";
import { Row } from "../lib/backend";
// Web and native use the same geographic projection, with live provider coordinates.
export default function ProviderMap({
  businesses,
  onSelect,
}: {
  businesses: Row[];
  onSelect: (b: Row) => void;
}) {
  const [width, setWidth] = useState(350);
  const height = 275,
    zoom = 12,
    scale = 256 * 2 ** zoom;
  const located = businesses.filter(
    (b) => Number.isFinite(b.latitude) && Number.isFinite(b.longitude),
  );
  const center = located[0] ?? { latitude: -6.7924, longitude: 39.2083 };
  const project = (lat: number, lon: number) => ({
    x: ((lon + 180) / 360) * scale,
    y:
      (0.5 -
        Math.log(
          (1 + Math.sin((lat * Math.PI) / 180)) /
            (1 - Math.sin((lat * Math.PI) / 180)),
        ) /
          (4 * Math.PI)) *
      scale,
  });
  const p = project(center.latitude, center.longitude),
    left = p.x - width / 2,
    top = p.y - height / 2;
  const tiles = [];
  for (
    let y = Math.floor(top / 256);
    y <= Math.floor((top + height) / 256);
    y++
  )
    for (
      let x = Math.floor(left / 256);
      x <= Math.floor((left + width) / 256);
      x++
    )
      tiles.push({ x, y });
  return (
    <View
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      style={{
        height,
        overflow: "hidden",
        backgroundColor: "#EDF0EB",
        borderRadius: 12,
      }}
    >
      {tiles.map((t) => (
        <Image
          key={`${t.x}-${t.y}`}
          source={{
            uri: `https://tile.openstreetmap.org/${zoom}/${t.x}/${t.y}.png`,
          }}
          style={{
            position: "absolute",
            left: t.x * 256 - left,
            top: t.y * 256 - top,
            width: 256,
            height: 256,
          }}
        />
      ))}
      {located.map((b) => {
        const m = project(b.latitude, b.longitude);
        return (
          <Tap
            key={b.id}
            label={`View ${b.name}`}
            onPress={() => onSelect(b)}
            style={{
              position: "absolute",
              left: m.x - left - 15,
              top: m.y - top - 30,
              width: 32,
              height: 36,
            }}
          >
            <Icon name="location" size={32} />
          </Tap>
        );
      })}
      <Text
        style={{
          position: "absolute",
          bottom: 4,
          right: 5,
          fontSize: 9,
          color: theme.muted,
          backgroundColor: "white",
        }}
      >
        © OpenStreetMap contributors
      </Text>
      {!located.length && (
        <Text
          style={{
            position: "absolute",
            top: 10,
            left: 10,
            fontSize: 12,
            backgroundColor: "white",
            padding: 8,
          }}
        >
          No provider coordinates available
        </Text>
      )}
    </View>
  );
}
