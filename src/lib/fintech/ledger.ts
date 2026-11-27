import {
  DEFAULT_BUDGET_LIMITS,
  MERCHANT_SETTLEMENT_ACCOUNT,
  SYSTEM_TREASURY_ACCOUNT,
  generateId,
  type DatabaseState,
  type DbTransaction,
  type DbUser,
} from "@/lib/db";
import {
  BUDGET_CATEGORY_LABELS,
  type BudgetCategory,
  type CategorySpend,
  type ScamVerdict,
} from "@/lib/types";

export interface LedgerInvariantReport {
  balanced: boolean;
  totalDebitsVnd: number;
  totalCreditsVnd: number;
  unbalancedEntryIds: string[];
  lineCount: number;
}

export function verifyLedgerInvariant(
  state: DatabaseState
): LedgerInvariantReport {
  let totalDebitsVnd = 0;
  let totalCreditsVnd = 0;
  const perEntry = new Map<string, { debit: number; credit: number }>();

  for (const line of state.journalLines) {
    if (!Number.isFinite(line.amountVnd) || line.amountVnd <= 0) {
      return {
        balanced: false,
        totalDebitsVnd,
        totalCreditsVnd,
        unbalancedEntryIds: [line.journalEntryId],
        lineCount: state.journalLines.length,
      };
    }

    const bucket = perEntry.get(line.journalEntryId) ?? { debit: 0, credit: 0 };
    if (line.entryType === "DEBIT") {
      totalDebitsVnd += line.amountVnd;
      bucket.debit += line.amountVnd;
    } else {
      totalCreditsVnd += line.amountVnd;
      bucket.credit += line.amountVnd;
    }
    perEntry.set(line.journalEntryId, bucket);
  }

  const unbalancedEntryIds: string[] = [];
  for (const [entryId, sums] of perEntry.entries()) {
    if (sums.debit !== sums.credit) {
      unbalancedEntryIds.push(entryId);
    }
  }

  return {
    balanced:
      totalDebitsVnd === totalCreditsVnd && unbalancedEntryIds.length === 0,
    totalDebitsVnd,
    totalCreditsVnd,
    unbalancedEntryIds,
    lineCount: state.journalLines.length,
  };
}

export function computeWalletBalanceFromJournal(
  state: DatabaseState,
  walletAccountCode: string
): number {
  let credits = 0;
  let debits = 0;
  for (const line of state.journalLines) {
    if (line.accountCode !== walletAccountCode) continue;
    if (line.entryType === "CREDIT") {
      credits += line.amountVnd;
    } else {
      debits += line.amountVnd;
    }
  }
  return credits - debits;
}

export function createOpeningWalletInState(params: {
  state: DatabaseState;
  userId: string;
  walletAccountCode: string;
  openingBalanceVnd: number;
  ownerFullName: string;
}): void {
  const { state, userId, walletAccountCode, openingBalanceVnd, ownerFullName } =
    params;
  if (!Number.isInteger(openingBalanceVnd) || openingBalanceVnd <= 0) {
    throw new Error("Số dư khởi tạo phải là số nguyên dương VND.");
  }

  const now = new Date().toISOString();
  const entryId = generateId("je_open");

  state.financialAccounts.push({
    id: generateId("acc_wallet"),
    code: walletAccountCode,
    ownerUserId: userId,
    accountType: "LIABILITY",
    currency: "VND",
    balanceVnd: openingBalanceVnd,
    createdAt: now,
  });

  const treasury = state.financialAccounts.find(
    (a) => a.code === SYSTEM_TREASURY_ACCOUNT
  );
  if (treasury) {
    treasury.balanceVnd -= openingBalanceVnd;
  }

  state.journalEntries.push({
    id: entryId,
    idempotencyKey: `opening-${walletAccountCode}-${entryId}`,
    description: `Bút toán nạp số dư khởi tạo ví ${ownerFullName} (${openingBalanceVnd.toLocaleString("vi-VN")} VND)`,
    userId,
    createdAt: now,
  });

  state.journalLines.push(
    {
      id: generateId("jl_d"),
      journalEntryId: entryId,
      accountCode: SYSTEM_TREASURY_ACCOUNT,
      entryType: "DEBIT",
      amountVnd: openingBalanceVnd,
      createdAt: now,
    },
    {
      id: generateId("jl_c"),
      journalEntryId: entryId,
      accountCode: walletAccountCode,
      entryType: "CREDIT",
      amountVnd: openingBalanceVnd,
      createdAt: now,
    }
  );

  const invariant = verifyLedgerInvariant(state);
  if (!invariant.balanced) {
    throw new Error("Vi phạm bất biến sổ cái kép khi khởi tạo tài khoản ví.");
  }
}

export function postDoubleEntryTransferInState(params: {
  state: DatabaseState;
  user: DbUser;
  idempotencyKey: string;
  recipientName: string;
  recipientAccount: string;
  recipientBank: string;
  amountVnd: number;
  category: BudgetCategory;
  note: string;
  riskScore: number;
  verdict: ScamVerdict;
}): { transaction: DbTransaction; newBalanceVnd: number } {
  const {
    state,
    user,
    idempotencyKey,
    recipientName,
    recipientAccount,
    recipientBank,
    amountVnd,
    category,
    note,
    riskScore,
    verdict,
  } = params;

  const roundedAmount = Math.trunc(amountVnd);
  if (!Number.isFinite(roundedAmount) || roundedAmount <= 0) {
    throw new Error("Số tiền chuyển khoản phải lớn hơn 0 VND.");
  }

  const walletAccount = state.financialAccounts.find(
    (a) => a.code === user.walletAccountCode
  );
  const settlementAccount = state.financialAccounts.find(
    (a) => a.code === MERCHANT_SETTLEMENT_ACCOUNT
  );

  if (!walletAccount || !settlementAccount) {
    throw new Error("Không tìm thấy tài khoản sổ cái hợp lệ để ghi nhận giao dịch.");
  }

  const currentJournalBalance = computeWalletBalanceFromJournal(
    state,
    user.walletAccountCode
  );
  if (currentJournalBalance < roundedAmount) {
    throw new Error("Số dư ví không đủ để thực hiện giao dịch này.");
  }

  const now = new Date().toISOString();
  const journalEntryId = generateId("je");
  const txId = generateId("tx");

  state.journalEntries.push({
    id: journalEntryId,
    idempotencyKey,
    description: `Chuyển khoản tới ${recipientName} (${recipientAccount} - ${recipientBank}): ${note}`,
    userId: user.id,
    createdAt: now,
  });

  state.journalLines.push(
    {
      id: generateId("jl_d"),
      journalEntryId,
      accountCode: walletAccount.code,
      entryType: "DEBIT",
      amountVnd: roundedAmount,
      createdAt: now,
    },
    {
      id: generateId("jl_c"),
      journalEntryId,
      accountCode: settlementAccount.code,
      entryType: "CREDIT",
      amountVnd: roundedAmount,
      createdAt: now,
    }
  );

  walletAccount.balanceVnd = currentJournalBalance - roundedAmount;
  settlementAccount.balanceVnd += roundedAmount;

  const invariant = verifyLedgerInvariant(state);
  if (!invariant.balanced) {
    throw new Error("Bất đối xứng sổ cái kép: Tổng Nợ không bằng Tổng Có.");
  }

  const transaction: DbTransaction = {
    id: txId,
    userId: user.id,
    journalEntryId,
    idempotencyKey,
    direction: "DEBIT",
    amountVnd: roundedAmount,
    recipientName,
    recipientAccount,
    recipientBank,
    category,
    note,
    riskScore,
    verdict,
    status: "COMPLETED",
    createdAt: now,
  };

  state.transactions.unshift(transaction);

  return {
    transaction,
    newBalanceVnd: walletAccount.balanceVnd,
  };
}

export function buildCategoryBudgetBreakdown(
  user: DbUser,
  transactions: DbTransaction[]
): {
  categories: CategorySpend[];
  monthlyBudgetVnd: number;
  monthlySpentVnd: number;
} {
  const limits = { ...DEFAULT_BUDGET_LIMITS, ...user.budgetLimits };
  const spentByCategory: Record<BudgetCategory, number> = {
    an_uong: 0,
    mua_sam: 0,
    hoa_don: 0,
    di_chuyen: 0,
    khac: 0,
  };

  for (const tx of transactions) {
    if (
      tx.userId === user.id &&
      tx.status === "COMPLETED" &&
      tx.direction === "DEBIT"
    ) {
      spentByCategory[tx.category] =
        (spentByCategory[tx.category] ?? 0) + tx.amountVnd;
    }
  }

  const orderedCategories: BudgetCategory[] = [
    "an_uong",
    "mua_sam",
    "hoa_don",
    "di_chuyen",
    "khac",
  ];

  const categories: CategorySpend[] = orderedCategories.map((category) => {
    const spentVnd = spentByCategory[category] ?? 0;
    const limitVnd = limits[category] ?? 0;
    const percentUsed =
      limitVnd > 0 ? Math.round((spentVnd / limitVnd) * 100) : 0;
    return {
      category,
      label: BUDGET_CATEGORY_LABELS[category],
      spentVnd,
      limitVnd,
      percentUsed,
    };
  });

  const monthlyBudgetVnd = categories.reduce((s, c) => s + c.limitVnd, 0);
  const monthlySpentVnd = categories.reduce((s, c) => s + c.spentVnd, 0);

  return { categories, monthlyBudgetVnd, monthlySpentVnd };
}
