import Link from "next/link";
import Label from "@/components/site/Label";
import TryLive from "@/components/sahayak/TryLive";

export const metadata = {
  title: "Try Sahayak live · Harleen Kaur",
  description: "Speak to Sahayak and watch it fill an insurance form, make an account or book a cab on a practice phone.",
};

export default function TrySahayakPage() {
  return (
    <main className="wrap">
      <section className="page-head">
        <Label>Live demo</Label>
        <h1 className="h-page">Try Sahayak</h1>
        <p className="try-intro">
          Talk to it like a parent would, in Hindi, Hinglish or English. Sahayak reads the screen, fills the form, asks before
          anything that can&apos;t be undone and tells the family what it did. This practice phone has three apps built for testing,
          so nothing real is booked or sent. The real app runs on Android; see the <Link href="/work/sahayak">project page</Link> for how it works.
        </p>
      </section>
      <TryLive />
    </main>
  );
}
