// Every test measures lettering with the face table (lookdev/faces.ts), which
// is set here rather than imported by lookdev/surface.ts so the viewer's
// bundle doesn't carry it.
import { faceWidth } from "./packages/client/src/lookdev/faces.ts";
import { measureOffline } from "./packages/client/src/lookdev/surface.ts";

measureOffline(faceWidth);
