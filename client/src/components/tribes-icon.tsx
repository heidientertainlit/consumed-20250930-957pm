import React, { type SVGProps } from "react";

interface TribesOverlapIconProps extends SVGProps<SVGSVGElement> {
  size?: number | string;
  strokeWidth?: number | string;
}

/** Two overlapping circles in the exact Lucide 24x24 stroke aesthetic. */
export function TribesOverlapIcon({
  size = 24,
  strokeWidth = 2,
  ...props
}: TribesOverlapIconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      <circle cx="9" cy="12" r="6" />
      <circle cx="15" cy="12" r="6" />
    </svg>
  );
}
