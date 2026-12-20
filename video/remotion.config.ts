import { Config } from "@remotion/cli/config";

Config.setVideoImageFormat("jpeg");
Config.setOverwriteOutput(true);
// Le rendu passe par le Chrome déjà installé plutôt que d'en télécharger un.
Config.setChromiumOpenGlRenderer("angle");
