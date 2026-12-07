<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');

function respond(int $status, array $payload): never
{
    http_response_code($status);
    echo json_encode($payload, JSON_UNESCAPED_SLASHES);
    exit;
}

function fail(int $status, string $message): never
{
    respond($status, ['error' => $message]);
}

function readJson(): array
{
    $raw = file_get_contents('php://input');
    $data = json_decode($raw === false ? '' : $raw, true);
    if (!is_array($data)) {
        fail(400, 'Request body must be valid JSON.');
    }
    return $data;
}

function requiredString(array $input, string $key, int $maxLength): string
{
    $value = trim((string)($input[$key] ?? ''));
    if ($value === '' || mb_strlen($value) > $maxLength) {
        fail(422, "A valid {$key} is required.");
    }
    return $value;
}

function database(array $config): PDO
{
    $dsn = sprintf(
        'mysql:host=%s;port=%d;dbname=%s;charset=utf8mb4',
        $config['host'],
        (int)$config['port'],
        $config['database']
    );
    return new PDO($dsn, $config['username'], $config['password'], [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES => false,
    ]);
}

function isLocalRequest(): bool
{
    $remoteAddress = (string)($_SERVER['REMOTE_ADDR'] ?? '');
    $serverAddress = (string)($_SERVER['SERVER_ADDR'] ?? '');
    $remoteAddress = preg_replace('/^::ffff:/i', '', $remoteAddress);
    $serverAddress = preg_replace('/^::ffff:/i', '', $serverAddress);
    return in_array($remoteAddress, ['127.0.0.1', '::1', '::ffff:127.0.0.1'], true)
        || ($serverAddress !== '' && $remoteAddress === $serverAddress);
}

function setupStatus(PDO $pdo): array
{
    $query = $pdo->query(
        'SELECT
            (SELECT COUNT(*) FROM farms) AS farm_count,
            (SELECT COUNT(*) FROM users) AS user_count,
            (SELECT COUNT(*) FROM farm_memberships WHERE role = \'owner\') AS owner_count'
    );
    $counts = $query->fetch();
    $farmCount = (int)$counts['farm_count'];
    $userCount = (int)$counts['user_count'];
    $ownerCount = (int)$counts['owner_count'];
    $state = $farmCount === 0 && $userCount === 0
        ? 'required'
        : ($farmCount === 1 && $ownerCount > 0 ? 'ready' : 'needs_admin');

    return [
        'state' => $state,
        'local_setup_allowed' => $state === 'required' && isLocalRequest(),
    ];
}

function registrationFarm(PDO $pdo): array
{
    $farms = $pdo->query('SELECT id, name FROM farms ORDER BY id LIMIT 2 FOR UPDATE')->fetchAll();
    if (!$farms) {
        fail(409, 'No farm is configured for registration. Ask the system administrator to set up this farm first.');
    }
    if (count($farms) !== 1) {
        fail(409, 'Registration requires one configured farm. Ask the system administrator to resolve the farm setup.');
    }
    return $farms[0];
}

function bearerToken(): string
{
    $headers = function_exists('getallheaders') ? getallheaders() : [];
    $authorization = $headers['Authorization'] ?? $headers['authorization'] ?? ($_SERVER['HTTP_AUTHORIZATION'] ?? '');
    if (!preg_match('/^Bearer\s+([A-Za-z0-9_-]+)$/i', $authorization, $matches)) {
        fail(401, 'Sign in is required.');
    }
    return $matches[1];
}

function currentUser(PDO $pdo): array
{
    $tokenHash = hash('sha256', bearerToken());
    $query = $pdo->prepare(
        'SELECT u.id, u.display_name, u.email, u.phone, u.platform_role
         FROM auth_tokens t
         JOIN users u ON u.id = t.user_id
         WHERE t.token_hash = ? AND t.expires_at > CURRENT_TIMESTAMP'
    );
    $query->execute([$tokenHash]);
    $user = $query->fetch();
    if (!$user) {
        fail(401, 'Session is invalid or expired. Please sign in again.');
    }
    return $user;
}

function membership(PDO $pdo, int $userId, int $farmId): array
{
    $query = $pdo->prepare(
        'SELECT role, scope_data FROM farm_memberships WHERE user_id = ? AND farm_id = ?'
    );
    $query->execute([$userId, $farmId]);
    $membership = $query->fetch();
    if (!$membership) {
        fail(403, 'You do not have access to this farm.');
    }
    return $membership;
}

function requireRole(array $membership, array $roles): void
{
    if (!in_array($membership['role'], $roles, true)) {
        fail(403, 'Your farm role does not allow this action.');
    }
}

function farmRoleCatalog(): array
{
    return [
        'owner' => ['label' => 'Farm Owner / Proprietor', 'group' => 'Leadership', 'description' => 'Full access to this farm, its team, operations, and financials.', 'permissions' => ['All farm modules', 'Manage team', 'Financials', 'Settings'], 'requestable' => false],
        'farm_administrator' => ['label' => 'Farm Administrator', 'group' => 'Leadership', 'description' => 'Manage staff and farm operations on behalf of the owner.', 'permissions' => ['Manage team', 'Operations', 'Settings', 'Reports'], 'requestable' => true],
        'manager' => ['label' => 'Farm Manager', 'group' => 'Leadership', 'description' => 'Oversee daily inventory, health, breeding, and supplies.', 'permissions' => ['Inventory', 'Health', 'Breeding', 'Feed and stock', 'Operational reports'], 'requestable' => true],
        'veterinarian' => ['label' => 'Veterinarian', 'group' => 'Health & breeding', 'description' => 'Manage diagnoses, treatments, vaccinations, and mortality records.', 'permissions' => ['Health records', 'View pigs', 'Health reports'], 'requestable' => true],
        'health_officer' => ['label' => 'Veterinary Assistant / Health Officer', 'group' => 'Health & breeding', 'description' => 'Record routine vaccinations, observations, and health follow-ups.', 'permissions' => ['Routine health records', 'View pigs'], 'requestable' => true],
        'breeding_technician' => ['label' => 'Breeding Technician / AI Specialist', 'group' => 'Health & breeding', 'description' => 'Maintain mating, pregnancy, farrowing, and lineage records.', 'permissions' => ['Breeding records', 'View pigs'], 'requestable' => true],
        'worker' => ['label' => 'Farm Worker / Caretaker', 'group' => 'Field operations', 'description' => 'Log daily care, weights, observations, and pen transfers.', 'permissions' => ['Limited pig updates', 'Feeding tasks', 'Health flags'], 'requestable' => true],
        'pen_supervisor' => ['label' => 'Pen / Section Supervisor', 'group' => 'Field operations', 'description' => 'Monitor and update pigs only in assigned pens.', 'permissions' => ['Assigned pens only', 'Limited pig updates', 'Verify worker entries'], 'scope' => 'pens', 'requestable' => true],
        'stock_clerk' => ['label' => 'Stock / Inventory Clerk', 'group' => 'Field operations', 'description' => 'Manage feed, medication, and supply stock.', 'permissions' => ['Feed and supply stock', 'View pigs'], 'requestable' => true],
        'sales_officer' => ['label' => 'Sales Officer / Marketer', 'group' => 'Commercial & finance', 'description' => 'Manage buyers and sales transactions.', 'permissions' => ['Sales', 'Buyer directory', 'View pigs'], 'requestable' => true],
        'accountant' => ['label' => 'Accountant / Finance Officer', 'group' => 'Commercial & finance', 'description' => 'Manage expenses, revenues, and financial reporting.', 'permissions' => ['Financial records', 'Financial reports', 'Read-only operations'], 'requestable' => true],
        'buyer' => ['label' => 'Buyer / Customer', 'group' => 'External access', 'description' => 'Limited access to personal invoices and purchase history.', 'permissions' => ['Own invoices only'], 'requestable' => true],
        'contract_veterinarian' => ['label' => 'Contract Veterinarian', 'group' => 'External access', 'description' => 'View health information only for assigned pigs.', 'permissions' => ['Assigned pigs only', 'Limited health records'], 'scope' => 'pig_tags', 'requestable' => true],
        'auditor' => ['label' => 'Auditor / Inspector', 'group' => 'External access', 'description' => 'Read-only access to farm records and audit logs.', 'permissions' => ['Read-only records', 'Audit logs'], 'requestable' => true],
        'consultant' => ['label' => 'Consultant / Advisor', 'group' => 'External access', 'description' => 'Read-only access to farm reports and assigned advisory data.', 'permissions' => ['Read-only reports'], 'requestable' => true],
        'super_admin' => ['label' => 'Super Admin (DIMKOL)', 'group' => 'System', 'description' => 'Platform-level administration across organizations and farms.', 'permissions' => ['System administration'], 'scope' => 'platform', 'requestable' => false],
    ];
}

function roleScopeData(array $role, mixed $rawValues): ?string
{
    $scopeKey = $role['scope'] ?? null;
    if (!in_array($scopeKey, ['pens', 'pig_tags'], true)) return null;
    if (!is_array($rawValues)) fail(422, 'Assigned scope must be a list.');
    if (count($rawValues) > 200) fail(422, 'A role can have no more than 200 assigned scope values.');

    $values = [];
    foreach ($rawValues as $value) {
        if (!is_string($value) && !is_numeric($value)) fail(422, 'Assigned scope values must be text.');
        $value = trim((string)$value);
        if ($value === '' || mb_strlen($value) > 120) fail(422, 'Assigned scope values must be between 1 and 120 characters.');
        $values[] = $value;
    }
    $values = array_values(array_unique($values));
    if (!$values) {
        fail(422, $scopeKey === 'pens'
            ? 'Assign at least one pen to this supervisor.'
            : 'Assign at least one pig tag to this contract veterinarian.');
    }
    return json_encode([$scopeKey => $values], JSON_UNESCAPED_SLASHES);
}

function scopeValues(array $membership, string $key): array
{
    $scope = json_decode((string)($membership['scope_data'] ?? ''), true);
    return is_array($scope) && is_array($scope[$key] ?? null) ? $scope[$key] : [];
}

function scopeContains(array $membership, string $key, string $value): bool
{
    foreach (scopeValues($membership, $key) as $allowedValue) {
        if (strcasecmp(trim((string)$allowedValue), trim($value)) === 0) return true;
    }
    return false;
}

function assertPigScope(array $membership, array $pig): void
{
    if ($membership['role'] === 'pen_supervisor' && !scopeContains($membership, 'pens', (string)($pig['pen'] ?? ''))) {
        fail(404, 'Pig record was not found.');
    }
    if ($membership['role'] === 'contract_veterinarian' && !scopeContains($membership, 'pig_tags', (string)($pig['tag_id'] ?? ''))) {
        fail(404, 'Pig record was not found.');
    }
    if (in_array($membership['role'], ['buyer', 'consultant'], true)) {
        fail(403, 'This role does not have access to farm inventory.');
    }
}

function addPigScopeFilter(array $membership, string &$sql, array &$params): void
{
    if (in_array($membership['role'], ['buyer', 'consultant'], true)) {
        fail(403, 'This role does not have access to farm inventory.');
    }
    $scopeKey = match ($membership['role']) {
        'pen_supervisor' => 'pens',
        'contract_veterinarian' => 'pig_tags',
        default => null,
    };
    if ($scopeKey === null) return;
    $values = scopeValues($membership, $scopeKey);
    if (!$values) {
        fail(403, 'This account has no assigned records. Contact the farm administrator.');
    }
    $column = $scopeKey === 'pens' ? 'pen' : 'tag_id';
    $sql .= ' AND ' . $column . ' IN (' . implode(', ', array_fill(0, count($values), '?')) . ')';
    array_push($params, ...$values);
}

function recordActivity(PDO $pdo, int $farmId, int $userId, string $entity, ?int $entityId, string $action, array $details = []): void
{
    $query = $pdo->prepare(
        'INSERT INTO activity_logs (farm_id, user_id, entity_type, entity_id, action, details)
         VALUES (?, ?, ?, ?, ?, ?)'
    );
    $query->execute([
        $farmId,
        $userId,
        $entity,
        $entityId,
        $action,
        $details ? json_encode($details, JSON_UNESCAPED_SLASHES) : null,
    ]);
}

function issueToken(PDO $pdo, int $userId): string
{
    $token = rtrim(strtr(base64_encode(random_bytes(32)), '+/', '-_'), '=');
    $query = $pdo->prepare(
        'INSERT INTO auth_tokens (token_hash, user_id, expires_at)
         VALUES (?, ?, DATE_ADD(CURRENT_TIMESTAMP, INTERVAL 30 DAY))'
    );
    $query->execute([hash('sha256', $token), $userId]);
    return $token;
}

function validatePig(array $input): array
{
    $tag = requiredString($input, 'tag_id', 64);
    $breed = requiredString($input, 'breed', 120);
    $sex = (string)($input['sex'] ?? '');
    if (!in_array($sex, ['Sow', 'Boar', 'Gilt', 'Barrow'], true)) {
        fail(422, 'Sex must be Sow, Boar, Gilt, or Barrow.');
    }

    $dob = trim((string)($input['date_of_birth'] ?? ''));
    if ($dob !== '') {
        $date = DateTimeImmutable::createFromFormat('!Y-m-d', $dob);
        if (!$date || $date->format('Y-m-d') !== $dob || $date > new DateTimeImmutable('today')) {
            fail(422, 'Date of birth must be a valid date no later than today.');
        }
    }

    $weight = $input['weight_kg'] ?? null;
    if ($weight !== null && $weight !== '') {
        if (!is_numeric($weight) || (float)$weight <= 0 || (float)$weight > 99999) {
            fail(422, 'Weight must be greater than zero.');
        }
        $weight = (float)$weight;
    } else {
        $weight = null;
    }

    return [
        'tag_id' => $tag,
        'name' => mb_substr(trim((string)($input['name'] ?? '')), 0, 120),
        'breed' => $breed,
        'sex' => $sex,
        'date_of_birth' => $dob === '' ? null : $dob,
        'weight_kg' => $weight,
        'source' => mb_substr(trim((string)($input['source'] ?? '')), 0, 180),
        'pen' => mb_substr(trim((string)($input['pen'] ?? '')), 0, 120),
    ];
}

function pigResponse(array $pig): array
{
    if (isset($pig['weight_kg']) && $pig['weight_kg'] !== null) {
        $pig['weight_kg'] = (float)$pig['weight_kg'];
    }
    return $pig;
}

$allowedOrigins = [];
$configPath = __DIR__ . '/config.local.php';
if (is_file($configPath)) {
    $config = require $configPath;
    $allowedOrigins = $config['allowed_origins'] ?? [];
}
$origin = $_SERVER['HTTP_ORIGIN'] ?? '';
if (in_array('*', $allowedOrigins, true)) {
    header('Access-Control-Allow-Origin: *');
} elseif ($origin !== '' && in_array($origin, $allowedOrigins, true)) {
    header('Access-Control-Allow-Origin: ' . $origin);
    header('Vary: Origin');
}
header('Access-Control-Allow-Headers: Authorization, Content-Type');
header('Access-Control-Allow-Methods: GET, POST, PUT, PATCH, OPTIONS');

if (($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'OPTIONS') {
    http_response_code(204);
    exit;
}

$method = strtoupper($_SERVER['REQUEST_METHOD'] ?? 'GET');
$route = trim((string)($_GET['route'] ?? ''), '/');

try {
    if (!is_file($configPath)) {
        fail(503, 'API is not configured. Copy config.example.php to config.local.php and set local MySQL credentials.');
    }
    if (!is_array($config)) {
        fail(500, 'API configuration is invalid.');
    }
    $pdo = database($config);

    if ($route === 'setup/status' && $method === 'GET') {
        respond(200, setupStatus($pdo));
    }

    if ($route === 'setup/bootstrap' && $method === 'POST') {
        if (!isLocalRequest()) {
            fail(403, 'Initial setup can only be completed from the XAMPP computer.');
        }

        $input = readJson();
        $farmName = requiredString($input, 'farm_name', 150);
        $name = requiredString($input, 'display_name', 120);
        $email = strtolower(trim((string)($input['email'] ?? '')));
        $phone = trim((string)($input['phone'] ?? ''));
        $password = (string)($input['password'] ?? '');
        $passwordConfirm = (string)($input['password_confirmation'] ?? '');
        if (($email === '' && $phone === '') || ($email !== '' && (!filter_var($email, FILTER_VALIDATE_EMAIL) || mb_strlen($email) > 191))) {
            fail(422, 'Provide a valid email address or phone number.');
        }
        if ($phone !== '' && !preg_match('/^[+0-9() .-]{7,32}$/', $phone)) {
            fail(422, 'Phone number format is invalid.');
        }
        if (strlen($password) < 10 || strlen($password) > 200) {
            fail(422, 'Password must be between 10 and 200 characters.');
        }
        if (!hash_equals($password, $passwordConfirm)) {
            fail(422, 'The passwords do not match.');
        }

        $lockName = 'dimkol_pig_inventory_first_run_setup';
        $lockQuery = $pdo->prepare('SELECT GET_LOCK(?, 0)');
        $lockQuery->execute([$lockName]);
        if ((int)$lockQuery->fetchColumn() !== 1) {
            fail(409, 'Initial setup is already in progress. Try again in a moment.');
        }
        if (setupStatus($pdo)['state'] !== 'required') {
            fail(409, 'Initial setup is unavailable because farm data already exists.');
        }

        $pdo->beginTransaction();
        try {
            $insertUser = $pdo->prepare(
                'INSERT INTO users (display_name, email, phone, password_hash) VALUES (?, ?, ?, ?)'
            );
            $insertUser->execute([
                $name,
                $email === '' ? null : $email,
                $phone === '' ? null : $phone,
                password_hash($password, PASSWORD_DEFAULT),
            ]);
            $ownerId = (int)$pdo->lastInsertId();

            $insertFarm = $pdo->prepare('INSERT INTO farms (name, created_by) VALUES (?, ?)');
            $insertFarm->execute([$farmName, $ownerId]);
            $farmId = (int)$pdo->lastInsertId();

            $insertMembership = $pdo->prepare(
                'INSERT INTO farm_memberships (farm_id, user_id, role) VALUES (?, ?, \'owner\')'
            );
            $insertMembership->execute([$farmId, $ownerId]);
            recordActivity($pdo, $farmId, $ownerId, 'farm', $farmId, 'initialized');
            $pdo->commit();
        } catch (PDOException $error) {
            if ($pdo->inTransaction()) $pdo->rollBack();
            if (($error->errorInfo[1] ?? null) === 1062) {
                fail(409, 'An account already uses that email or phone number.');
            }
            throw $error;
        } catch (Throwable $error) {
            if ($pdo->inTransaction()) $pdo->rollBack();
            throw $error;
        }

        respond(201, [
            'status' => 'ready',
            'farm' => ['id' => $farmId, 'name' => $farmName],
            'owner' => ['display_name' => $name, 'email' => $email ?: null, 'phone' => $phone ?: null],
        ]);
    }

    if ($route === 'health' && $method === 'GET') {
        respond(200, ['status' => 'ok', 'database' => 'connected']);
    }

    if ($route === 'roles' && $method === 'GET') {
        respond(200, ['roles' => farmRoleCatalog()]);
    }

    if ($route === 'team' && $method === 'GET') {
        $user = currentUser($pdo);
        $farmId = filter_var($_GET['farm_id'] ?? null, FILTER_VALIDATE_INT);
        if (!$farmId) fail(422, 'A valid farm_id is required.');
        $farmMembership = membership($pdo, (int)$user['id'], $farmId);
        requireRole($farmMembership, ['owner', 'farm_administrator']);

        $members = $pdo->prepare(
            'SELECT u.id, u.display_name, u.email, u.phone, m.role, m.scope_data, m.created_at
             FROM farm_memberships m
             JOIN users u ON u.id = m.user_id
             WHERE m.farm_id = ? ORDER BY m.created_at, u.display_name'
        );
        $members->execute([$farmId]);
        $roleRequests = $pdo->prepare(
            'SELECT r.id, r.user_id, u.display_name, u.email, u.phone, r.role, r.created_at
             FROM farm_role_requests r
             JOIN users u ON u.id = r.user_id
             WHERE r.farm_id = ? AND r.status = \'pending\'
             ORDER BY r.created_at, u.display_name'
        );
        $roleRequests->execute([$farmId]);
        respond(200, [
            'members' => $members->fetchAll(),
            'role_requests' => $roleRequests->fetchAll(),
            'roles' => farmRoleCatalog(),
        ]);
    }

    if ($route === 'team/role-requests' && $method === 'POST') {
        $user = currentUser($pdo);
        $input = readJson();
        $farmId = filter_var($input['farm_id'] ?? null, FILTER_VALIDATE_INT);
        $requestId = filter_var($input['request_id'] ?? null, FILTER_VALIDATE_INT);
        $action = (string)($input['action'] ?? '');
        if (!$farmId || !$requestId) fail(422, 'A valid farm_id and request_id are required.');
        if (!in_array($action, ['approve', 'reject'], true)) fail(422, 'Action must be approve or reject.');
        $farmMembership = membership($pdo, (int)$user['id'], $farmId);
        requireRole($farmMembership, ['owner', 'farm_administrator']);

        $pdo->beginTransaction();
        try {
            $requestQuery = $pdo->prepare(
                'SELECT id, user_id, role FROM farm_role_requests
                 WHERE id = ? AND farm_id = ? AND status = \'pending\' FOR UPDATE'
            );
            $requestQuery->execute([$requestId, $farmId]);
            $request = $requestQuery->fetch();
            if (!$request) fail(404, 'Role request was not found or has already been reviewed.');
            if ($request['role'] === 'farm_administrator' && $farmMembership['role'] !== 'owner') {
                fail(403, 'Only the farm owner can approve a farm administrator request.');
            }

            if ($action === 'approve') {
                $roles = farmRoleCatalog();
                $role = $request['role'];
                if (!isset($roles[$role]) || !$roles[$role]['requestable']) {
                    fail(422, 'This requested role cannot be approved.');
                }
                $scopeData = roleScopeData($roles[$role], $input['assigned_scope'] ?? []);
                $insertMembership = $pdo->prepare(
                    'INSERT INTO farm_memberships (farm_id, user_id, role, scope_data) VALUES (?, ?, ?, ?)'
                );
                $insertMembership->execute([$farmId, $request['user_id'], $role, $scopeData]);
                $updateRequest = $pdo->prepare(
                    'UPDATE farm_role_requests SET status = \'approved\', scope_data = ?, reviewed_by = ?, reviewed_at = CURRENT_TIMESTAMP
                     WHERE id = ?'
                );
                $updateRequest->execute([$scopeData, $user['id'], $requestId]);
                recordActivity($pdo, $farmId, (int)$user['id'], 'role_request', (int)$requestId, 'approved', ['role' => $role]);
            } else {
                $updateRequest = $pdo->prepare(
                    'UPDATE farm_role_requests SET status = \'rejected\', reviewed_by = ?, reviewed_at = CURRENT_TIMESTAMP
                     WHERE id = ?'
                );
                $updateRequest->execute([$user['id'], $requestId]);
                recordActivity($pdo, $farmId, (int)$user['id'], 'role_request', (int)$requestId, 'rejected', ['role' => $request['role']]);
            }
            $pdo->commit();
        } catch (PDOException $error) {
            if ($pdo->inTransaction()) $pdo->rollBack();
            if (($error->errorInfo[1] ?? null) === 1062) {
                fail(409, 'This account is already a member of the farm.');
            }
            throw $error;
        } catch (Throwable $error) {
            if ($pdo->inTransaction()) $pdo->rollBack();
            throw $error;
        }
        respond(200, ['status' => $action === 'approve' ? 'approved' : 'rejected']);
    }

    if ($route === 'auth/register' && $method === 'POST') {
        $input = readJson();
        $name = requiredString($input, 'display_name', 120);
        $email = strtolower(trim((string)($input['email'] ?? '')));
        $phone = trim((string)($input['phone'] ?? ''));
        $role = (string)($input['role'] ?? '');
        $password = (string)($input['password'] ?? '');
        $roles = farmRoleCatalog();
        if (!isset($roles[$role]) || !$roles[$role]['requestable']) {
            fail(422, 'Choose a farm role that can request access.');
        }
        if (($email === '' && $phone === '') || ($email !== '' && !filter_var($email, FILTER_VALIDATE_EMAIL))) {
            fail(422, 'Provide a valid email address or phone number.');
        }
        if ($phone !== '' && !preg_match('/^[+0-9() .-]{7,32}$/', $phone)) {
            fail(422, 'Phone number format is invalid.');
        }
        if (strlen($password) < 10 || strlen($password) > 200) {
            fail(422, 'Password must be between 10 and 200 characters.');
        }

        $pdo->beginTransaction();
        try {
            $farm = registrationFarm($pdo);
            $insertUser = $pdo->prepare(
                'INSERT INTO users (display_name, email, phone, password_hash) VALUES (?, ?, ?, ?)'
            );
            $insertUser->execute([$name, $email === '' ? null : $email, $phone === '' ? null : $phone, password_hash($password, PASSWORD_DEFAULT)]);
            $userId = (int)$pdo->lastInsertId();
            $farmId = (int)$farm['id'];
            $insertRequest = $pdo->prepare(
                'INSERT INTO farm_role_requests (farm_id, user_id, role) VALUES (?, ?, ?)'
            );
            $insertRequest->execute([$farmId, $userId, $role]);
            recordActivity($pdo, $farmId, $userId, 'role_request', (int)$pdo->lastInsertId(), 'created', ['role' => $role]);
            $token = issueToken($pdo, $userId);
            $pdo->commit();
        } catch (PDOException $error) {
            if ($pdo->inTransaction()) $pdo->rollBack();
            if (($error->errorInfo[1] ?? null) === 1062) {
                fail(409, 'An account already uses that email or phone number.');
            }
            throw $error;
        } catch (Throwable $error) {
            if ($pdo->inTransaction()) $pdo->rollBack();
            throw $error;
        }
        respond(201, [
            'access_token' => $token,
            'user' => ['id' => $userId, 'display_name' => $name, 'email' => $email ?: null, 'phone' => $phone ?: null, 'platform_role' => null],
            'role_request' => ['farm_id' => $farmId, 'role' => $role, 'status' => 'pending'],
        ]);
    }

    if ($route === 'auth/request-role' && $method === 'POST') {
        $user = currentUser($pdo);
        $input = readJson();
        $role = (string)($input['role'] ?? '');
        $roles = farmRoleCatalog();
        if (!isset($roles[$role]) || !$roles[$role]['requestable']) {
            fail(422, 'Choose a farm role that can request access.');
        }

        $pdo->beginTransaction();
        try {
            $farm = registrationFarm($pdo);
            $farmId = (int)$farm['id'];
            $membershipQuery = $pdo->prepare(
                'SELECT 1 FROM farm_memberships WHERE farm_id = ? AND user_id = ?'
            );
            $membershipQuery->execute([$farmId, $user['id']]);
            if ($membershipQuery->fetch()) fail(409, 'This account already has access to the farm.');

            $requestQuery = $pdo->prepare(
                'SELECT id, status FROM farm_role_requests WHERE farm_id = ? AND user_id = ? FOR UPDATE'
            );
            $requestQuery->execute([$farmId, $user['id']]);
            $existingRequest = $requestQuery->fetch();
            if ($existingRequest && $existingRequest['status'] === 'pending') {
                fail(409, 'Your farm access request is already waiting for approval.');
            }
            if ($existingRequest && $existingRequest['status'] === 'approved') {
                fail(409, 'This account already has an approved farm access request.');
            }
            if ($existingRequest) {
                $updateRequest = $pdo->prepare(
                    'UPDATE farm_role_requests
                     SET role = ?, scope_data = NULL, status = \'pending\', reviewed_by = NULL,
                         reviewed_at = NULL, created_at = CURRENT_TIMESTAMP
                     WHERE id = ?'
                );
                $updateRequest->execute([$role, $existingRequest['id']]);
                $requestId = (int)$existingRequest['id'];
            } else {
                $insertRequest = $pdo->prepare(
                    'INSERT INTO farm_role_requests (farm_id, user_id, role) VALUES (?, ?, ?)'
                );
                $insertRequest->execute([$farmId, $user['id'], $role]);
                $requestId = (int)$pdo->lastInsertId();
            }
            recordActivity($pdo, $farmId, (int)$user['id'], 'role_request', $requestId, 'created', ['role' => $role]);
            $pdo->commit();
        } catch (Throwable $error) {
            if ($pdo->inTransaction()) $pdo->rollBack();
            throw $error;
        }
        respond(202, ['status' => 'pending', 'role' => $role]);
    }

    if ($route === 'auth/login' && $method === 'POST') {
        $input = readJson();
        $identity = trim((string)($input['identity'] ?? ''));
        $password = (string)($input['password'] ?? '');
        if ($identity === '' || $password === '') {
            fail(422, 'Email or phone and password are required.');
        }
        if (filter_var($identity, FILTER_VALIDATE_EMAIL)) {
            $query = $pdo->prepare(
                'SELECT id, display_name, email, phone, platform_role, password_hash
                 FROM users WHERE email = ? LIMIT 1'
            );
            $query->execute([strtolower($identity)]);
        } else {
            $query = $pdo->prepare(
                'SELECT id, display_name, email, phone, platform_role, password_hash
                 FROM users WHERE phone = ? LIMIT 1'
            );
            $query->execute([$identity]);
        }
        $user = $query->fetch();
        if (!$user || !password_verify($password, $user['password_hash'])) {
            fail(401, 'Email/phone or password is incorrect.');
        }
        $token = issueToken($pdo, (int)$user['id']);
        unset($user['password_hash']);
        respond(200, ['access_token' => $token, 'user' => $user]);
    }

    if ($route === 'auth/logout' && $method === 'POST') {
        $user = currentUser($pdo);
        $delete = $pdo->prepare('DELETE FROM auth_tokens WHERE token_hash = ?');
        $delete->execute([hash('sha256', bearerToken())]);
        respond(200, ['status' => 'signed_out']);
    }

    if ($route === 'auth/me' && $method === 'GET') {
        $user = currentUser($pdo);
        $query = $pdo->prepare(
            'SELECT f.id, f.name, m.role, m.scope_data FROM farms f
             JOIN farm_memberships m ON m.farm_id = f.id
             WHERE m.user_id = ? ORDER BY f.name'
        );
        $query->execute([$user['id']]);
        $roleRequestQuery = $pdo->prepare(
            'SELECT r.id, r.role, r.status, r.created_at, f.name AS farm_name
             FROM farm_role_requests r
             JOIN farms f ON f.id = r.farm_id
             WHERE r.user_id = ? AND r.status IN (\'pending\', \'rejected\')
             ORDER BY r.created_at DESC LIMIT 1'
        );
        $roleRequestQuery->execute([$user['id']]);
        respond(200, [
            'user' => $user,
            'farms' => $query->fetchAll(),
            'pending_role_request' => $roleRequestQuery->fetch() ?: null,
        ]);
    }

    if ($route === 'farms' && $method === 'GET') {
        $user = currentUser($pdo);
        $query = $pdo->prepare(
            'SELECT f.id, f.name, m.role, m.scope_data FROM farms f
             JOIN farm_memberships m ON m.farm_id = f.id
             WHERE m.user_id = ? ORDER BY f.name'
        );
        $query->execute([$user['id']]);
        respond(200, ['farms' => $query->fetchAll()]);
    }

    if ($route === 'pigs' && $method === 'GET') {
        $user = currentUser($pdo);
        $farmId = filter_var($_GET['farm_id'] ?? null, FILTER_VALIDATE_INT);
        if (!$farmId) fail(422, 'A valid farm_id is required.');
        $farmMembership = membership($pdo, (int)$user['id'], $farmId);
        $status = (string)($_GET['status'] ?? 'active');
        if (!in_array($status, ['active', 'archived', 'deceased', 'all'], true)) {
            fail(422, 'Status filter is invalid.');
        }
        $sql = 'SELECT id, farm_id, tag_id, name, breed, sex, date_of_birth, weight_kg, source, pen, status, death_cause, created_at, updated_at
                FROM pigs WHERE farm_id = ?';
        $params = [$farmId];
        addPigScopeFilter($farmMembership, $sql, $params);
        if ($status !== 'all') {
            $sql .= ' AND status = ?';
            $params[] = $status;
        }
        $sql .= ' ORDER BY tag_id';
        $query = $pdo->prepare($sql);
        $query->execute($params);
        respond(200, ['pigs' => array_map('pigResponse', $query->fetchAll())]);
    }

    if ($route === 'pigs' && $method === 'POST') {
        $user = currentUser($pdo);
        $input = readJson();
        $farmId = filter_var($input['farm_id'] ?? null, FILTER_VALIDATE_INT);
        if (!$farmId) fail(422, 'A valid farm_id is required.');
        $farmMembership = membership($pdo, (int)$user['id'], $farmId);
        requireRole($farmMembership, ['owner', 'farm_administrator', 'manager', 'pen_supervisor']);
        $pig = validatePig($input);
        if ($farmMembership['role'] === 'pen_supervisor'
            && !scopeContains($farmMembership, 'pens', $pig['pen'])) {
            fail(403, 'You may only add pigs to your assigned pens.');
        }
        $pdo->beginTransaction();
        try {
            $query = $pdo->prepare(
                'INSERT INTO pigs (farm_id, tag_id, name, breed, sex, date_of_birth, weight_kg, source, pen, created_by, updated_by)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
            );
            $query->execute([
                $farmId, $pig['tag_id'], $pig['name'], $pig['breed'], $pig['sex'], $pig['date_of_birth'],
                $pig['weight_kg'], $pig['source'], $pig['pen'], $user['id'], $user['id'],
            ]);
        } catch (PDOException $error) {
            if (($error->errorInfo[1] ?? null) === 1062) {
                $pdo->rollBack();
                fail(409, 'That tag ID is already registered for this farm.');
            }
            throw $error;
        }
        $pigId = (int)$pdo->lastInsertId();
        recordActivity($pdo, $farmId, (int)$user['id'], 'pig', $pigId, 'created', ['tag_id' => $pig['tag_id']]);
        $pdo->commit();
        respond(201, ['id' => $pigId]);
    }

    if (preg_match('#^pigs/(\d+)$#', $route, $matches) && $method === 'GET') {
        $user = currentUser($pdo);
        $query = $pdo->prepare(
            'SELECT id, farm_id, tag_id, name, breed, sex, date_of_birth, weight_kg, source, pen, status, death_cause, created_at, updated_at
             FROM pigs WHERE id = ?'
        );
        $query->execute([(int)$matches[1]]);
        $pig = $query->fetch();
        if (!$pig) fail(404, 'Pig record was not found.');
        $farmMembership = membership($pdo, (int)$user['id'], (int)$pig['farm_id']);
        assertPigScope($farmMembership, $pig);
        respond(200, ['pig' => pigResponse($pig)]);
    }

    if (preg_match('#^pigs/(\d+)$#', $route, $matches) && $method === 'PUT') {
        $user = currentUser($pdo);
        $pigId = (int)$matches[1];
        $query = $pdo->prepare('SELECT id, farm_id, tag_id, pen FROM pigs WHERE id = ?');
        $query->execute([$pigId]);
        $existing = $query->fetch();
        if (!$existing) fail(404, 'Pig record was not found.');
        $farmMembership = membership($pdo, (int)$user['id'], (int)$existing['farm_id']);
        assertPigScope($farmMembership, $existing);
        $input = readJson();
        if (in_array($farmMembership['role'], ['worker', 'pen_supervisor'], true)) {
            $allowed = ['weight_kg', 'source', 'pen'];
            if (array_diff(array_keys($input), $allowed)) {
                fail(403, 'This role may update weight, source, and pen only.');
            }
            $updates = [];
            $params = [];
            foreach ($allowed as $field) {
                if (array_key_exists($field, $input)) {
                    if ($field === 'weight_kg' && $input[$field] !== null && (!is_numeric($input[$field]) || (float)$input[$field] <= 0)) {
                        fail(422, 'Weight must be greater than zero.');
                    }
                    if ($farmMembership['role'] === 'pen_supervisor' && $field === 'pen'
                        && !scopeContains($farmMembership, 'pens', (string)$input[$field])) {
                        fail(403, 'You may only assign pigs to your designated pens.');
                    }
                    $updates[] = "{$field} = ?";
                    $params[] = $field === 'weight_kg' ? ($input[$field] === null ? null : (float)$input[$field]) : mb_substr(trim((string)$input[$field]), 0, $field === 'source' ? 180 : 120);
                }
            }
            if (!$updates) fail(422, 'At least one permitted field is required.');
        } else {
            requireRole($farmMembership, ['owner', 'farm_administrator', 'manager']);
            $pig = validatePig($input);
            $updates = ['tag_id = ?', 'name = ?', 'breed = ?', 'sex = ?', 'date_of_birth = ?', 'weight_kg = ?', 'source = ?', 'pen = ?'];
            $params = array_values($pig);
        }
        $params[] = $user['id'];
        $params[] = $pigId;
        $pdo->beginTransaction();
        try {
            $update = $pdo->prepare('UPDATE pigs SET ' . implode(', ', $updates) . ', updated_by = ? WHERE id = ?');
            $update->execute($params);
            recordActivity($pdo, (int)$existing['farm_id'], (int)$user['id'], 'pig', $pigId, 'updated');
            $pdo->commit();
        } catch (PDOException $error) {
            $pdo->rollBack();
            if (($error->errorInfo[1] ?? null) === 1062) {
                fail(409, 'That tag ID is already registered for this farm.');
            }
            throw $error;
        }
        respond(200, ['status' => 'updated']);
    }

    if (preg_match('#^pigs/(\d+)/status$#', $route, $matches) && $method === 'PATCH') {
        $user = currentUser($pdo);
        $pigId = (int)$matches[1];
        $query = $pdo->prepare('SELECT id, farm_id, tag_id, pen FROM pigs WHERE id = ?');
        $query->execute([$pigId]);
        $existing = $query->fetch();
        if (!$existing) fail(404, 'Pig record was not found.');
        $farmMembership = membership($pdo, (int)$user['id'], (int)$existing['farm_id']);
        assertPigScope($farmMembership, $existing);
        $input = readJson();
        $status = (string)($input['status'] ?? '');
        $cause = mb_substr(trim((string)($input['death_cause'] ?? '')), 0, 500);
        if ($status === 'archived') {
            requireRole($farmMembership, ['owner', 'farm_administrator', 'manager']);
        } elseif ($status === 'deceased') {
            requireRole($farmMembership, ['owner', 'farm_administrator', 'manager', 'veterinarian']);
        } elseif ($status === 'active') {
            requireRole($farmMembership, ['owner', 'farm_administrator', 'manager']);
        } else {
            fail(422, 'Status must be active, archived, or deceased.');
        }
        $pdo->beginTransaction();
        $update = $pdo->prepare('UPDATE pigs SET status = ?, death_cause = ?, updated_by = ? WHERE id = ?');
        $update->execute([$status, $cause, $user['id'], $pigId]);
        recordActivity($pdo, (int)$existing['farm_id'], (int)$user['id'], 'pig', $pigId, $status, ['death_cause' => $cause]);
        $pdo->commit();
        respond(200, ['status' => $status]);
    }

    fail(404, 'API route was not found.');
} catch (Throwable $error) {
    if (isset($pdo) && $pdo instanceof PDO && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    error_log('[DIMKOL API] ' . $error->getMessage());
    fail(500, 'The server could not complete this request.');
}
