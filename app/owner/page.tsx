import { redirect } from "next/navigation";

export default function OwnerPage() {
  redirect("/custom-made?mode=cms&section=designs");
}
