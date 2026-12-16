import React from "react";
import { useLocalSearchParams } from "expo-router";
import CustomerDesign from "../screens/CustomerDesign";
export default function Screen(){const params=useLocalSearchParams();return <CustomerDesign key={`${params.business??""}-${params.category??""}`} kind="services"/>;}
