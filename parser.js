/**
 * Pure, dependency-free parser for natural voice payment phrases.
 * Examples:
 *  - "Pay 100 rupees for biscuits" -> totalAmount: 100, description: "Biscuits"
 *  - "pay 10 for biscut and 30 for milk" -> totalAmount: 40, description: "Biscut (₹10), Milk (₹30)"
 */

const NUMBER_WORDS = {
  zero: 0,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
  thirteen: 13,
  fourteen: 14,
  fifteen: 15,
  sixteen: 16,
  seventeen: 17,
  eighteen: 18,
  nineteen: 19,
  twenty: 20,
  thirty: 30,
  forty: 40,
  fifty: 50,
  sixty: 60,
  seventy: 70,
  eighty: 80,
  ninety: 90,
  hundred: 100,
};

function replaceSimpleNumberWords(text) {
  let result = text;
  // Handle compound tens + units like "twenty five" -> "25"
  result = result.replace(
    /\b(twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)[\s-]+(one|two|three|four|five|six|seven|eight|nine)\b/gi,
    (_, tens, unit) => String(NUMBER_WORDS[tens.toLowerCase()] + NUMBER_WORDS[unit.toLowerCase()])
  );
  // Handle "one hundred" / "two hundred" -> "100" / "200"
  result = result.replace(
    /\b(one|two|three|four|five|six|seven|eight|nine)\s+hundred\b/gi,
    (_, count) => String(NUMBER_WORDS[count.toLowerCase()] * 100)
  );
  // Handle single number words
  const singleWordPattern = new RegExp(`\\b(${Object.keys(NUMBER_WORDS).join('|')})\\b`, 'gi');
  return result.replace(singleWordPattern, (word) => String(NUMBER_WORDS[word.toLowerCase()]));
}

function capitalizeWords(str) {
  return str
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/\b[a-z]/g, (ch) => ch.toUpperCase());
}

function formatAmountNumber(num) {
  if (!Number.isFinite(num)) return '';
  return Number.isInteger(num) ? String(num) : num.toFixed(2).replace(/\.?0+$/, '');
}

function cleanItemLabel(rawLabel) {
  return rawLabel
    .replace(/^[\s,.\-–]+|[\s,.\-–]+$/g, '')
    .replace(/^(?:for|to|towards|on)\s+/i, '')
    .replace(/\b(?:please|thanks|thank you|only)\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Parse a spoken or typed payment instruction into structured fields.
 * @param {string} rawText
 * @returns {{ totalAmount: number | null, formattedAmount: string, items: Array<{ amount: number, label: string }>, description: string, rawText: string }}
 */
export function parseVoicePaymentText(rawText) {
  const original = String(rawText || '').trim();
  if (!original) {
    return {
      totalAmount: null,
      formattedAmount: '',
      items: [],
      description: '',
      rawText: '',
    };
  }

  const normalized = replaceSimpleNumberWords(original)
    .replace(/₹|rs\.?|inr/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  // Split multi-item clauses joined by ", ", " and ", " & ", or " plus " when followed by another number
  const clauses = normalized
    .split(/(?:\s*,\s*|\s+(?:and|plus)\s+|&\s*)(?=(?:pay|send|transfer)?\s*\d)/i)
    .map((part) => part.trim())
    .filter(Boolean);

  const items = [];
  let standaloneTotal = 0;

  // Pattern: "<optional verb> <amount> <optional currency> <optional 'for'> <item>"
  const clauseRegex =
    /^(?:pay|send|transfer|give)?\s*(\d+(?:\.\d{1,2})?)\s*(?:rupees?|bucks?)?\s*(?:(?:for|towards|on)\s+(.+))?$/i;

  for (const clause of clauses) {
    const match = clause.match(clauseRegex);
    if (match) {
      const amount = Number.parseFloat(match[1]);
      if (!Number.isFinite(amount) || amount <= 0) continue;

      const label = match[2] ? cleanItemLabel(match[2]) : '';
      if (label) {
        items.push({ amount, label: capitalizeWords(label) });
      } else {
        standaloneTotal += amount;
      }
      continue;
    }

    // Fallback: "<item> <amount>" e.g. "biscuits 100 rupees"
    const reverseMatch = clause.match(/^(.+?)\s+(\d+(?:\.\d{1,2})?)\s*(?:rupees?|bucks?)?$/i);
    if (reverseMatch) {
      const amount = Number.parseFloat(reverseMatch[2]);
      const label = cleanItemLabel(reverseMatch[1].replace(/^(?:pay|send|transfer|for)\s+/i, ''));
      if (Number.isFinite(amount) && amount > 0) {
        if (label) {
          items.push({ amount, label: capitalizeWords(label) });
        } else {
          standaloneTotal += amount;
        }
      }
    }
  }

  // Last-resort numeric extraction if clauses didn't match cleanly
  if (items.length === 0 && standaloneTotal === 0) {
    const nums = normalized.match(/\d+(?:\.\d{1,2})?/g);
    if (nums) {
      standaloneTotal = nums.reduce((sum, n) => sum + Number.parseFloat(n), 0);
    }
  }

  const itemsTotal = items.reduce((sum, item) => sum + item.amount, 0);
  const rawTotal = itemsTotal + standaloneTotal;
  const totalAmount = rawTotal > 0 ? Math.round(rawTotal * 100) / 100 : null;

  let description = '';
  if (items.length === 1) {
    description = items[0].label;
  } else if (items.length > 1) {
    description = items
      .map((item) => `${item.label} (₹${formatAmountNumber(item.amount)})`)
      .join(', ');
  }

  return {
    totalAmount,
    formattedAmount: totalAmount !== null ? formatAmountNumber(totalAmount) : '',
    items,
    description,
    rawText: original,
  };
}
