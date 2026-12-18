"use client";

import type { CategoryDto } from "@/lib/types";
import { AiAdvisorDialog } from "@/components/ai/AiAdvisorDialog";

interface AiGearAdvisorModalProps {
  isOpen: boolean;
  onClose: () => void;
  categories?: CategoryDto[];
}

export function AiGearAdvisorModal({
  isOpen,
  onClose,
  categories,
}: AiGearAdvisorModalProps) {
  return <AiAdvisorDialog isOpen={isOpen} onClose={onClose} categories={categories} />;
}
