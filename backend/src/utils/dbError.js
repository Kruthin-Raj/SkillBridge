/**
 * Maps raw PostgreSQL / PostgREST / network database errors into safe,
 * user-friendly HTTP responses without exposing table, column, or constraint names.
 * @author = kruthinraj
 */

export const DOWNTIME_MESSAGE =
  "Shhh... it's bedtime right now! 😴 I'm busy taking a quick nap, try again later.";

export const isHtmlOrDowntimeError = (text) => {
  if (!text || typeof text !== 'string') return false;
  return (
    /<[a-z][\s\S]*>/i.test(text) ||
    text.includes('<!DOCTYPE') ||
    text.includes('<html') ||
    text.includes('<body') ||
    /521|502|503|504|cloudflare|web server is down/i.test(text) ||
    /fetch failed|econnrefused|enotfound|etimedout|network\s*error/i.test(text)
  );
};

export const isSensitiveDbText = (text) => {
  if (!text || typeof text !== 'string') return false;
  return (
    /duplicate key value|violates unique constraint|violates foreign key constraint|violates check constraint|violates not-null constraint/i.test(
      text
    ) ||
    /null value in column|invalid input syntax for type|value too long for type|numeric field overflow/i.test(
      text
    ) ||
    /column "[^"]+" (of relation|does not exist)|relation "[^"]+" does not exist|schema cache|SQLSTATE|PGRST\d+/i.test(
      text
    )
  );
};

const UNIQUE_CONSTRAINT_MESSAGES = [
  ['exchanges_listing_id_proposer_id', 'You have already proposed a swap for this listing.'],
  ['bids_listing_id_bidder_id', 'You have already placed a bid on this listing.'],
  ['team_applications_listing_id_applicant_id', 'You have already applied to this team.'],
  ['reviews_listing_id_reviewer_id', 'You have already submitted a review for this listing.'],
  ['users_email', 'An account with this email already exists.'],
  ['colleges_domain', 'This college domain already exists.'],
  ['college_requests', 'A request for this college has already been submitted.'],
];

const CHECK_CONSTRAINT_MESSAGES = [
  ['exchanges_not_self', 'You cannot propose a swap on your own listing.'],
  ['reviews_not_self', 'You cannot review yourself.'],
  ['reports_not_self', 'You cannot report yourself.'],
  ['listings_mode_fields', 'Listing details do not match the selected listing mode.'],
];

const matchHint = (combined, table) => {
  for (const [hint, message] of table) {
    if (combined.includes(hint)) return message;
  }
  return null;
};

/**
 * Returns `{ status, message }` safe to send to API clients.
 * Never echoes raw SQL, table names, column names, or constraint identifiers.
 */
export const mapDbError = (error) => {
  if (!error) {
    return { status: 500, message: 'An unexpected error occurred. Please try again.' };
  }

  const rawMsg = typeof error === 'string' ? error : String(error.message || '');
  const rawDetails = typeof error?.details === 'string' ? error.details : '';
  const rawHint = typeof error?.hint === 'string' ? error.hint : '';
  const combined = `${rawMsg} ${rawDetails} ${rawHint}`.trim();

  if (isHtmlOrDowntimeError(combined)) {
    return { status: 503, message: DOWNTIME_MESSAGE };
  }

  const code = String(error?.code || '').trim();

  if (code === '23505' || /duplicate key value|violates unique constraint/i.test(combined)) {
    return {
      status: 409,
      message:
        matchHint(combined, UNIQUE_CONSTRAINT_MESSAGES) ||
        'This action has already been completed or conflicts with an existing record.',
    };
  }

  if (code === '23503' || /violates foreign key constraint/i.test(combined)) {
    return {
      status: 400,
      message: 'The referenced item could not be found or is no longer available.',
    };
  }

  if (code === '23502' || /null value in column|violates not-null constraint/i.test(combined)) {
    return {
      status: 400,
      message: 'Some required information is missing. Please check your input and try again.',
    };
  }

  if (code === '23514' || /violates check constraint/i.test(combined)) {
    return {
      status: 400,
      message:
        matchHint(combined, CHECK_CONSTRAINT_MESSAGES) ||
        'One or more fields contain invalid values. Please check your input.',
    };
  }

  if (
    code === '22P02' ||
    code === '22003' ||
    code === '22001' ||
    /invalid input syntax|value too long for type|numeric field overflow/i.test(combined)
  ) {
    return {
      status: 400,
      message: 'Invalid input or identifier format. Please check your request and try again.',
    };
  }

  if (code === '42703' || code === 'PGRST204' || /column .* does not exist|schema cache/i.test(combined)) {
    return {
      status: 500,
      message: 'Unable to save some fields right now. Please try again later.',
    };
  }

  if (code === 'PGRST116') {
    return {
      status: 404,
      message: 'Requested record was not found.',
    };
  }

  if (code === '42501') {
    return {
      status: 403,
      message: 'You are not allowed to perform this action.',
    };
  }

  return {
    status: 500,
    message: 'A database error occurred while processing your request. Please try again.',
  };
};

export const sanitizeDbErrorMessage = (error) => mapDbError(error).message;
