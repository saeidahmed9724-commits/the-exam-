/**
 * Exact 60 Microeconomics review questions marked important ("التخلف"):
 * 38 MCQ (س1، س2، س4، س21، س30..س63) + 22 TF (س106..س122، س138..س142).
 */
export const IMPORTANT_MICROECONOMICS_IDS = new Set<string>([
  // 38 MCQ
  'micro_mcq_1',
  'micro_mcq_2',
  'micro_mcq_4',
  'micro_mcq_21',
  'micro_mcq_30',
  'micro_mcq_31',
  'micro_mcq_32',
  'micro_mcq_33',
  'micro_mcq_34',
  'micro_mcq_35',
  'micro_mcq_36',
  'micro_mcq_37',
  'micro_mcq_38',
  'micro_mcq_39',
  'micro_mcq_40',
  'micro_mcq_41',
  'micro_mcq_42',
  'micro_mcq_43',
  'micro_mcq_44',
  'micro_mcq_45',
  'micro_mcq_46',
  'micro_mcq_47',
  'micro_mcq_48',
  'micro_mcq_49',
  'micro_mcq_50',
  'micro_mcq_51',
  'micro_mcq_52',
  'micro_mcq_53',
  'micro_mcq_54',
  'micro_mcq_55',
  'micro_mcq_56',
  'micro_mcq_57',
  'micro_mcq_58',
  'micro_mcq_59',
  'micro_mcq_60',
  'micro_mcq_61',
  'micro_mcq_62',
  'micro_mcq_63',
  // 22 TF
  'micro_tf_106',
  'micro_tf_107',
  'micro_tf_108',
  'micro_tf_109',
  'micro_tf_110',
  'micro_tf_111',
  'micro_tf_112',
  'micro_tf_113',
  'micro_tf_114',
  'micro_tf_115',
  'micro_tf_116',
  'micro_tf_117',
  'micro_tf_118',
  'micro_tf_119',
  'micro_tf_120',
  'micro_tf_121',
  'micro_tf_122',
  'micro_tf_138',
  'micro_tf_139',
  'micro_tf_140',
  'micro_tf_141',
  'micro_tf_142',
]);

/** Matches both bundled `micro_*` IDs and live Supabase `retake_micro_*` copies. */
export function isDefaultImportantQuestionId(id: string): boolean {
  if (!id) return false;
  return IMPORTANT_MICROECONOMICS_IDS.has(id.replace(/^retake_/, ''));
}

