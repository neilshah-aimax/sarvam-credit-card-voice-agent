import { redirect } from "next/navigation";

// The activation link in the "card dispatched" SMS opens the customer's application page,
// where the card can be activated.
export default function Activate({ params }: { params: { id: string } }) {
  redirect(`/apply/${params.id}`);
}
