/* The two views of the app (D-048): this folder's page is the aesthetic one, src/simple the simple one. Both Settings use this. */
import { kept } from "./ui/store";

/** The server answers `/` with the chosen view from now on. Second windows close: the other view has other screens. */
export async function switchView(to: "simple" | "aesthetic", go = () => location.assign("/")): Promise<void> {
  const name = to == "simple" ? "simple" : kept().dark ? "dark" : "light",
    answer = await fetch(`/api/app/look?name=${name}`, { method: "POST" });
  if (!answer.ok) throw new Error("The view could not be changed.");
  await fetch("/api/app/windows/close", { method: "POST" }).catch(() => {}); // only the desktop app has windows to close
  go();
}
