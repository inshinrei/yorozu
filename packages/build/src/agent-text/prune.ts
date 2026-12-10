// Pre-registered 2026-12-10, before any ablation score existed.
// Do not change the comparison after scores exist.
//
// Score: integer 0–10 per replicate. Median of an even count is the mean of the two central values.
// Start from the smallest set, C. Adopt a larger set only when its median is at least 2 points
// above the set currently kept. A larger set with fewer than 2 uncontaminated replicates cannot be adopted.
// Automated probes are the primary score. A blinded judge scores the same rubric. If the two
// decisions differ, keep the smaller set.

export interface ConditionScores {
    A: Array<number>
    B: Array<number>
    C: Array<number>
}

export type InstructionSet = "A" | "B" | "C"

let RANK: Record<InstructionSet, number> = { C: 0, B: 1, A: 2 }

export function median(values: Array<number>): number {
    if (values.length === 0) {
        throw new Error("median of empty scores")
    }
    let sorted = [...values].sort((left, right) => left - right)
    let mid = Math.floor(sorted.length / 2)
    if (sorted.length % 2 === 1) return sorted[mid]
    return (sorted[mid - 1] + sorted[mid]) / 2
}

export function chooseInstructionSet(scores: ConditionScores): InstructionSet {
    let medC = median(scores.C)
    let keep: InstructionSet = "C"
    if (scores.B.length >= 2 && median(scores.B) >= medC + 2) {
        keep = "B"
    }
    let bar = keep === "C" ? medC : median(scores.B)
    if (scores.A.length >= 2 && median(scores.A) >= bar + 2) {
        keep = "A"
    }
    return keep
}

export function decideKeep(auto: ConditionScores, judge: ConditionScores): InstructionSet {
    let fromAuto = chooseInstructionSet(auto)
    let fromJudge = chooseInstructionSet(judge)
    if (fromAuto === fromJudge) return fromAuto
    return RANK[fromAuto] < RANK[fromJudge] ? fromAuto : fromJudge
}
