import { applyTerritoryLayout, parseTerritoryLayout } from "@/content/territory-layout";
import layoutSource from "@/content/territory-layout.json";
import { territoryBoundary, territoryObjects } from "@/content/territory-map";
import { MapArt } from "./map-art";
import { MapBuildings } from "./map-buildings";
import { TerritoryMap } from "./territory-map";

const layout = parseTerritoryLayout(layoutSource);
const objects = applyTerritoryLayout(territoryObjects, layout);
export const mapTitle = "Карта комплекса";

export function TerritoryContent({ mini = false }: { mini?: boolean }) {
  return (
    <main className="territory-frame" id="territory-content">
      <TerritoryMap objects={objects} mini={mini} intro={
        <header className="territory-intro">
          <h1>{mapTitle}</h1>
          <p>Дома и места отдыха в дубовой роще</p>
        </header>
      }>
        <MapArt boundary={territoryBoundary} />
        <MapBuildings objects={territoryObjects} illustrations={layout.illustrations} />
      </TerritoryMap>
    </main>
  );
}
