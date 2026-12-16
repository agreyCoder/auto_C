import React, { useState } from "react";
import {
  ActivityIndicator,
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
  type GestureResponderEvent,
  type LayoutChangeEvent,
} from "react-native";
import * as Location from "expo-location";
import { colors } from "./ui";

export type MapCoordinates = {
  latitude: number;
  longitude: number;
};

type Props = {
  onPick: (coordinates: MapCoordinates) => void;
};

type MapCenter = {
  latitude: number;
  longitude: number;
};

const TILE_SIZE = 256;
const INITIAL_CENTER = { latitude: -6.7924, longitude: 39.2083 };
const INITIAL_ZOOM = 14;

function toWorldPixels({ latitude, longitude }: MapCenter, zoom: number) {
  const scale = TILE_SIZE * 2 ** zoom;
  const safeLatitude = Math.max(-85.0511, Math.min(85.0511, latitude));
  const sinLatitude = Math.sin((safeLatitude * Math.PI) / 180);
  return {
    x: ((longitude + 180) / 360) * scale,
    y:
      ((0.5 -
        Math.log((1 + sinLatitude) / (1 - sinLatitude)) / (4 * Math.PI)) *
        scale),
  };
}

function fromWorldPixels(x: number, y: number, zoom: number): MapCenter {
  const scale = TILE_SIZE * 2 ** zoom;
  const wrappedX = ((x % scale) + scale) % scale;
  const boundedY = Math.max(0, Math.min(scale, y));
  const n = Math.PI - (2 * Math.PI * boundedY) / scale;
  return {
    latitude: (180 / Math.PI) * Math.atan(Math.sinh(n)),
    longitude: (wrappedX / scale) * 360 - 180,
  };
}

export default function EmergencyLocationPicker({ onPick }: Props) {
  const [center, setCenter] = useState<MapCenter>(INITIAL_CENTER);
  const [selected, setSelected] = useState<MapCenter | null>(null);
  const [zoom, setZoom] = useState(INITIAL_ZOOM);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState("");

  function onMapLayout(event: LayoutChangeEvent) {
    const { width, height } = event.nativeEvent.layout;
    setSize({ width, height });
  }

  function selectPoint(event: GestureResponderEvent) {
    if (!size.width || !size.height) return;
    const centerPixels = toWorldPixels(center, zoom);
    const left = centerPixels.x - size.width / 2;
    const top = centerPixels.y - size.height / 2;
    const point = fromWorldPixels(
      left + event.nativeEvent.locationX,
      top + event.nativeEvent.locationY,
      zoom,
    );
    setCenter(point);
    setSelected(point);
    onPick(point);
    setError("");
  }

  async function useCurrentLocation() {
    setLocating(true);
    setError("");
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (permission.status !== "granted") {
        setError("Location permission was not granted. You can still select a point on the map.");
        return;
      }
      const position = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      const point = {
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
      };
      setCenter(point);
      setSelected(point);
      onPick(point);
    } catch (locationError) {
      setError(
        locationError instanceof Error
          ? `Could not get your location: ${locationError.message}`
          : "Could not get your location. Try selecting a point on the map.",
      );
    } finally {
      setLocating(false);
    }
  }

  const centerPixels = toWorldPixels(center, zoom);
  const left = centerPixels.x - size.width / 2;
  const top = centerPixels.y - size.height / 2;
  const tiles = [];
  if (size.width && size.height) {
    const tileCount = 2 ** zoom;
    const firstX = Math.floor(left / TILE_SIZE);
    const lastX = Math.floor((left + size.width) / TILE_SIZE);
    const firstY = Math.max(0, Math.floor(top / TILE_SIZE));
    const lastY = Math.min(
      tileCount - 1,
      Math.floor((top + size.height) / TILE_SIZE),
    );
    for (let tileY = firstY; tileY <= lastY; tileY += 1) {
      for (let rawX = firstX; rawX <= lastX; rawX += 1) {
        const tileX = ((rawX % tileCount) + tileCount) % tileCount;
        tiles.push({
          key: `${zoom}/${rawX}/${tileY}`,
          uri: `https://tile.openstreetmap.org/${zoom}/${tileX}/${tileY}.png`,
          left: rawX * TILE_SIZE - left,
          top: tileY * TILE_SIZE - top,
        });
      }
    }
  }

  return (
    <View style={styles.container}>
      <Text style={styles.label}>Choose your location</Text>
      <Text style={styles.helpText}>
        Tap the map to place the pin, or use your current location.
      </Text>
      <View style={styles.zoomControls}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Zoom out"
          disabled={zoom <= 3}
          onPress={() => setZoom((current) => Math.max(3, current - 1))}
          style={styles.zoomButton}
        >
          <Text style={styles.zoomText}>−</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Zoom in"
          disabled={zoom >= 18}
          onPress={() => setZoom((current) => Math.min(18, current + 1))}
          style={styles.zoomButton}
        >
          <Text style={styles.zoomText}>+</Text>
        </Pressable>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Select a point on the map"
        onLayout={onMapLayout}
        onPress={selectPoint}
        style={styles.map}
      >
        {tiles.map((tile) => (
          <View
            key={tile.key}
            pointerEvents="none"
            style={[styles.tile, { left: tile.left, top: tile.top }]}
          >
            <Image
              source={{ uri: tile.uri }}
              resizeMode="stretch"
              style={styles.tileImage}
            />
          </View>
        ))}
        <View pointerEvents="none" style={styles.pinContainer}>
          <Text style={styles.pin}>📍</Text>
        </View>
        <View pointerEvents="none" style={styles.attribution}>
          <Text style={styles.attributionText}>© OpenStreetMap contributors</Text>
        </View>
      </Pressable>
      {selected && (
        <Text style={styles.coordinates}>
          Selected: {selected.latitude.toFixed(5)}, {selected.longitude.toFixed(5)}
        </Text>
      )}
      <Pressable
        accessibilityRole="button"
        onPress={useCurrentLocation}
        disabled={locating}
        style={({ pressed }) => [
          styles.locationButton,
          pressed && !locating && styles.pressed,
          locating && styles.disabled,
        ]}
      >
        {locating ? (
          <ActivityIndicator color={colors.orange} />
        ) : (
          <Text style={styles.locationButtonText}>◎  Use my current location</Text>
        )}
      </Pressable>
      {!!error && (
        <Text accessibilityRole="alert" style={styles.error}>
          {error}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 8 },
  label: { color: colors.ink, fontSize: 14, fontWeight: "700", marginTop: 8 },
  helpText: { color: colors.muted, fontSize: 13, lineHeight: 18 },
  map: {
    height: 240,
    overflow: "hidden",
    borderRadius: 14,
    backgroundColor: "#E8EEF0",
  },
  tile: { position: "absolute", width: TILE_SIZE, height: TILE_SIZE },
  tileImage: { width: TILE_SIZE, height: TILE_SIZE },
  pinContainer: {
    position: "absolute",
    left: "50%",
    top: "50%",
    marginLeft: -17,
    marginTop: -34,
  },
  pin: { fontSize: 32 },
  zoomControls: { flexDirection: "row", justifyContent: "flex-end", gap: 6 },
  zoomButton: {
    width: 34,
    height: 34,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "white",
    borderRadius: 9,
    boxShadow: "0px 1px 5px rgba(23,42,54,0.2)",
  },
  zoomText: { color: colors.ink, fontSize: 21, fontWeight: "700", lineHeight: 25 },
  attribution: {
    position: "absolute",
    right: 5,
    bottom: 4,
    paddingHorizontal: 4,
    paddingVertical: 2,
    borderRadius: 3,
    backgroundColor: "rgba(255,255,255,0.86)",
  },
  attributionText: { color: "#36454F", fontSize: 9 },
  coordinates: { color: colors.muted, fontSize: 12 },
  locationButton: {
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "#F5C5A9",
    borderRadius: 12,
    backgroundColor: "#FFF7F2",
    paddingHorizontal: 12,
  },
  locationButtonText: { color: "#BF4B17", fontSize: 14, fontWeight: "700" },
  error: { color: "#A33B2F", fontSize: 12, lineHeight: 17 },
  pressed: { opacity: 0.75 },
  disabled: { opacity: 0.6 },
});
