"use client";
import { useParams } from "next/navigation";
import LeadDetailsPage from "@/app/components/leads/LeadDetailsPage";

export default function TrainerLeadDetailsPage() {
  const { id } = useParams<{ id: string }>();
  return <LeadDetailsPage key={id} id={Number(id)} trainerAccess />;
}
