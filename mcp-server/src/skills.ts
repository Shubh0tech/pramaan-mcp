/** The domain Skills shipped with the server (skills/<name>/SKILL.md). */

import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

import { SKILLS_DIR } from "./tasks.js";

export interface SkillInfo {
  name: string;
  file: string;
  description: string;
}

export async function listSkills(dir: string = SKILLS_DIR): Promise<SkillInfo[]> {
  let entries: string[] = [];
  try {
    entries = await readdir(dir);
  } catch {
    return [];
  }
  const skills: SkillInfo[] = [];
  for (const name of entries.sort()) {
    const file = path.join(dir, name, "SKILL.md");
    try {
      const text = await readFile(file, "utf8");
      const desc = /^description:\s*(.+)$/m.exec(text)?.[1]?.trim() ?? "";
      skills.push({ name, file, description: desc });
    } catch {
      /* not a skill folder */
    }
  }
  return skills;
}
