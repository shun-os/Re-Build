import ShelterMap from "@/components/ShelterMapLoader";
import { loadShelters } from "@/lib/loadShelters";

export default async function Home() {
  const shelters = await loadShelters();
  return (
    <main>
      <ShelterMap shelters={shelters} />
    </main>
  );
}
