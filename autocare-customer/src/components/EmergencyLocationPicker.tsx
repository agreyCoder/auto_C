import React, { useRef, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import MapView, { Marker, PROVIDER_GOOGLE } from "react-native-maps";
import * as Location from "expo-location";
import { colors } from "./ui";

export type MapCoordinates = {
  latitude: number;
  longitude: number;
};

type Props = {
  onPick: (coordinates: MapCoordinates) => void;
};

const INITIAL_REGION = {
  latitude: -6.7924,
  longitude: 39.2083,
  latitudeDelta: 0.035,
  longitudeDelta: 0.035,
};

export default function EmergencyLocationPicker({ onPick }: Props) {
  const mapRef = useRef<MapView | null>(null);
  const [selected, setSelected] = useState<MapCoordinates | null>(null);
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState("");

  function selectPoint(coordinates: MapCoordinates) {
    setSelected(coordinates);
    onPick(coordinates);
    setError("");
  }

  async function useCurrentLocation() {
    setLocating(true);
    setError("");
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (permission.status !== "granted") {
        setError(
          "Location permission was not granted. You can still select a point on the map.",
        );
        return;
      }
      const position = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      const point = {
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
      };
      mapRef.current?.animateToRegion(
        { ...INITIAL_REGION, ...point },
        500,
      );
      selectPoint(point);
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

  return (
    <View style={styles.container}>
      <Text style={styles.label}>Choose your location</Text>
      <Text style={styles.helpText}>
        Tap the map to place the pin, or use your current location.
      </Text>
      <View style={styles.mapContainer}>
        <MapView
          ref={mapRef}
          provider={PROVIDER_GOOGLE}
          initialRegion={INITIAL_REGION}
          onPress={(event) => selectPoint(event.nativeEvent.coordinate)}
          style={styles.map}
          accessibilityLabel="Google map. Tap to choose your location."
        >
          {selected && (
            <Marker
              coordinate={selected}
              draggable
              onDragEnd={(event) =>
                selectPoint(event.nativeEvent.coordinate)
              }
              title="Assistance location"
            />
          )}
        </MapView>
      </View>
      {selected && (
        <Text style={styles.coordinates}>
          Selected: {selected.latitude.toFixed(5)},{" "}
          {selected.longitude.toFixed(5)}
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
          <Text style={styles.locationButtonText}>
            ◎ Use my current location
          </Text>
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
  mapContainer: {
    height: 240,
    overflow: "hidden",
    borderRadius: 14,
    backgroundColor: "#E8EEF0",
  },
  map: { flex: 1 },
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
