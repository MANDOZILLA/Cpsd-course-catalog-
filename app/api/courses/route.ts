import { NextResponse } from "next/server";
import { parse, HTMLElement } from "node-html-parser";
import type { Course } from "@/lib/types";

export const revalidate = 21600;

function parseGrades(gradesStr: string): string[] {
  const grades: string[] = [];
  const cleaned = gradesStr.replace(/grades?:?\s*/i, "").trim();
  const parts = cleaned.split(/[,&/\s]+/);
  for (const part of parts) {
    const match = part.match(/^(9|10|11|12)$/);
    if (match) grades.push(match[1]);
  }
  const unique: string[] = [];
  for (const g of grades) {
    if (!unique.includes(g)) unique.push(g);
  }
  return unique;
}

function parseCredits(creditsStr: string): number {
  const match = creditsStr.match(/[\d.]+/);
  return match ? parseFloat(match[0]) : 0;
}

function parseLevel(title: string, levelStr: string): string {
  const combined = (title + " " + levelStr).toLowerCase();
  if (combined.includes("ap ") || combined.includes("advanced placement")) return "AP";
  if (combined.includes("honors earned") || combined.includes("earned honors")) return "Honors Earned";
  if (combined.includes("honors option")) return "Honors Option";
  if (combined.includes("honors")) return "Honors";
  return "";
}

function extractMeta(line: string) {
  function extract(pattern: RegExp): string {
    const match = line.match(pattern);
    if (!match) return "";
    return match[1].trim().replace(/\|.*$/, "").trim();
  }

  return {
    grades: extract(/Grade[s]?:\s*([^|]+)/i),
    credits: extract(/Credits?:\s*([^|]+)/i),
    level: extract(/Level:\s*([^|]+)/i),
    classType: extract(/Class Type:\s*([^|]+)/i),
    prereqs: extract(/Pre\/Co-Requisites?:\s*([^|]+)/i),
    department: extract(/Department:\s*([^|]+)/i),
  };
}

function getAllTextContent(el: HTMLElement): string {
  return el.text || "";
}

export async function GET() {
  try {
    const response = await fetch("https://portal.cpsd.us/course_catalog/", {
      next: { revalidate: 21600 },
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; CRLS-Course-Catalog/1.0)",
      },
    });

    if (!response.ok) {
      return NextResponse.json(
        { error: "Failed to fetch course catalog" },
        { status: 502 }
      );
    }

    const html = await response.text();
    const root = parse(html);
    const courses: Course[] = [];

    // Get the full text content and split into blocks
    // Each course starts with a bold tag containing a course ID pattern
    const boldElements = root.querySelectorAll("b, strong");

    for (let i = 0; i < boldElements.length; i++) {
      const bold = boldElements[i];
      const text = bold.text.trim();

      // Course ID pattern: letter + 3 digits + optional letter
      const courseIdMatch = text.match(/^([A-Z]\d{3}[A-Z]?)\s+(.+)$/);
      if (!courseIdMatch) continue;

      const id = courseIdMatch[1];
      const fullTitle = courseIdMatch[2].trim();

      // Walk siblings to find description and meta line
      let description = "";
      let metaLine = "";

      // Try to find the parent paragraph/div and look at following siblings
      const parent = bold.parentNode as HTMLElement | null;
      if (parent) {
        // Get all text from siblings after this bold element in the parent
        const parentHtml = parent.innerHTML;
        const boldHtml = bold.outerHTML;
        const afterBold = parentHtml.substring(
          parentHtml.indexOf(boldHtml) + boldHtml.length
        );
        const afterRoot = parse(afterBold);
        const afterText = afterRoot.text.trim();

        if (afterText.match(/Grade[s]?:/i)) {
          metaLine = afterText;
        } else if (afterText) {
          description = afterText;
        }
      }

      // If we didn't find a meta line in the parent, look at following siblings of parent
      if (!metaLine) {
        let nextSib = parent?.nextElementSibling as HTMLElement | null;
        const descParts: string[] = [];
        let safety = 0;

        while (nextSib && safety < 8) {
          safety++;
          const sibText = getAllTextContent(nextSib).trim();

          if (sibText.match(/Grade[s]?:/i)) {
            metaLine = sibText;
            break;
          }

          // Stop if we hit another course
          if (sibText.match(/^[A-Z]\d{3}[A-Z]?\s+/)) break;
          if (nextSib.querySelector && nextSib.querySelector("b, strong")) {
            const innerBold = nextSib.querySelector("b, strong");
            if (innerBold && innerBold.text.match(/^[A-Z]\d{3}[A-Z]?\s+/)) break;
          }

          if (sibText) descParts.push(sibText);
          nextSib = nextSib.nextElementSibling as HTMLElement | null;
        }

        if (!description) description = descParts.join(" ");
      }

      const meta = extractMeta(metaLine);
      const level = parseLevel(fullTitle, meta.level);
      const earnedCollegeCredit =
        fullTitle.toLowerCase().includes("college credit") ||
        description.toLowerCase().includes("college credit") ||
        description.toLowerCase().includes("earned college credit");

      courses.push({
        id,
        title: fullTitle,
        department: meta.department || "General",
        grades: parseGrades(meta.grades),
        credits: parseCredits(meta.credits),
        level,
        classType: meta.classType,
        prereqs: meta.prereqs,
        description: description.trim(),
        earnedCollegeCredit,
      });
    }

    return NextResponse.json(courses);
  } catch (error) {
    console.error("Course fetch error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
