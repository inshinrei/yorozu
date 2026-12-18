export { extractEmailsFromClipboard, readClipboardSource } from "./clipboard"
export type { ClipboardDataLike, ClipboardExtractResult, ClipboardSource } from "./clipboard"
export { extractEmails, extractEmailsFromString } from "./extract"
export { createEmailExtractor } from "./extractor"
export type { EmailExtractor, ExtractorMeta } from "./extractor"
export { compileEmailTemplate, wildcardMatch } from "./template"
export type { CompiledTemplate } from "./template"
export { EmailExtractError } from "./errors"
export type { EmailExtractErrorCode } from "./errors"
export { sniffBytes } from "./sniff"
export type { SniffResult } from "./sniff"
export { detectFormat, guessDelimiter } from "./formats"
export type {
    CsvOptions,
    DedupeOptions,
    EmailParts,
    EmailPredicate,
    EmailSource,
    EmailSourceFormat,
    EmailTemplate,
    EmailTemplateObject,
    ExtractedEmail,
    ExtractEmailsOptions,
    ExtractInput,
    ExtractProgress,
    ExtractResult,
    ExtractStats,
    InvalidCandidate,
    InvalidReason,
    LocalSyntax,
    ResolvedFormat,
} from "./types"
