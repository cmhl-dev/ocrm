import React from "react";
import { Composition } from "remotion";

import { Presentation } from "./Presentation";
import { FPS, TOTAL_PRESENTATION } from "./theme";

export const RemotionRoot: React.FC = () => (
  // Présentation d'OCRM en motion design, format paysage.
  <Composition
    id="Presentation"
    component={Presentation}
    durationInFrames={TOTAL_PRESENTATION}
    fps={FPS}
    width={1920}
    height={1080}
    defaultProps={{ musique: true }}
  />
);
