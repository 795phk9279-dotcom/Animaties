import React from "react";
import { Composition } from "remotion";
import { BridgeShort, BRIDGE_FRAMES } from "./videos/bridge/Bridge";
import { VasaBlocking } from "./videos/vasa/Blocking";
import { ShipPreview, TURN_FRAMES } from "./videos/vasa/ShipPreview";
import { TOTAL as VASA_FRAMES } from "./videos/vasa/story";

export const Root: React.FC = () => (
  <>
    <Composition id="BridgeShort" component={BridgeShort} durationInFrames={BRIDGE_FRAMES} fps={30} width={1080} height={1920} />
    <Composition id="VasaBlocking" component={VasaBlocking} durationInFrames={VASA_FRAMES} fps={30} width={540} height={960} />
    <Composition id="VasaShip" component={ShipPreview} defaultProps={{ mode: "turn" as const }} durationInFrames={TURN_FRAMES} fps={30} width={1080} height={1920} />
    <Composition id="VasaShipStory" component={ShipPreview} defaultProps={{ mode: "story" as const }} durationInFrames={VASA_FRAMES} fps={30} width={1080} height={1920} />
  </>
);
