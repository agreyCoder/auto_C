module.exports = ({ config }) => {
  const androidGoogleMapsApiKey = process.env.GOOGLE_MAPS_ANDROID_API_KEY;
  const iosGoogleMapsApiKey = process.env.GOOGLE_MAPS_IOS_API_KEY;
  const platform = process.env.EAS_BUILD_PLATFORM;

  if (
    process.env.EAS_BUILD === "true" &&
    ((platform === "android" && !androidGoogleMapsApiKey) ||
      (platform === "ios" && !iosGoogleMapsApiKey) ||
      (!platform && (!androidGoogleMapsApiKey || !iosGoogleMapsApiKey)))
  ) {
    throw new Error(
      "Set the platform's GOOGLE_MAPS_*_API_KEY in the EAS build environment.",
    );
  }

  return {
    ...config,
    plugins: [
      ...(config.plugins ?? []),
      "@react-native-community/datetimepicker",
      [
        "react-native-maps",
        {
          androidGoogleMapsApiKey,
          iosGoogleMapsApiKey,
        },
      ],
    ],
  };
};
