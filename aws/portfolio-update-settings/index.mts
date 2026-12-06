import { DynamoDBClient, UpdateItemCommand } from '@aws-sdk/client-dynamodb'

const dynamodb = new DynamoDBClient({})

interface SettingsRequest {
  body?: string | null
  requestContext?: {
    authorizer?: {
      jwt?: {
        claims?: Record<string, unknown>
      }
    }
  }
}

function json(statusCode: number, body: { error: string } | { businessPartnerCount: number }) {
  return {
    statusCode,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  }
}

function hasAdminGroup(groups: unknown) {
  if (Array.isArray(groups)) return groups.includes('admins')
  // HTTP API can render a single-element group claim as an unquoted list.
  if (groups === '[admins]') return true
  if (typeof groups !== 'string') return false
  try {
    const parsed = JSON.parse(groups)
    return Array.isArray(parsed) && parsed.includes('admins')
  } catch {
    return false
  }
}

export const handler = async (event: SettingsRequest) => {
  const claims = event.requestContext?.authorizer?.jwt?.claims
  if (claims?.token_use !== 'access' || !hasAdminGroup(claims['cognito:groups'])) {
    return json(403, { error: 'Admin access required' })
  }

  let count: unknown
  try {
    count = JSON.parse(event.body ?? '')?.businessPartnerCount
  } catch {
    return json(400, { error: 'Expected a JSON request body' })
  }
  if (typeof count !== 'number' || !Number.isSafeInteger(count) || count < 0) {
    return json(400, { error: 'Expected a non-negative whole number' })
  }

  await dynamodb.send(new UpdateItemCommand({
    TableName: 'PortfolioSettings',
    Key: { id: { S: 'site' } },
    UpdateExpression: 'SET businessPartnerCount = :count',
    ExpressionAttributeValues: { ':count': { N: String(count) } },
  }))

  return json(200, { businessPartnerCount: count })
}
