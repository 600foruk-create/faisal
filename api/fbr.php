<?php
declare(strict_types=1);

const FBR_ENDPOINTS = [
    'SANDBOX' => 'https://esp.fbr.gov.pk:8244/FBR/v1/api/Live/PostData',
    'PRODUCTION' => 'https://gw.fbr.gov.pk/imsp/v1/api/Live/PostData',
];

function map_payment_mode_to_fbr(string $mode): int
{
    switch ($mode) {
        case 'CASH':
            return 1;
        case 'CARD':
            return 2;
        case 'BANK':
            return 6;
        case 'SPLIT':
            return 5;
        default:
            return 1;
    }
}

function normalize_pct_code(?string $hsCode): string
{
    $digits = preg_replace('/\D/', '', (string)$hsCode);
    if ($digits === null || $digits === '') {
        return '39172390';
    }
    if (strlen($digits) >= 8) {
        return substr($digits, 0, 8);
    }
    return str_pad($digits, 8, '0', STR_PAD_RIGHT);
}

function build_fbr_invoice_payload(
    array $invoice,
    array $items,
    string $posId,
    string $buyerPhone = '',
    string $buyerCnic = '',
    string $buyerNtn = '',
    ?string $refUsin = null,
    array $pctCodesByProductId = []
): array {
    $isReturn = ($invoice['invoice_type'] ?? 'SALE') === 'RETURN';
    $fbrInvoiceType = $isReturn ? 3 : 1;

    $totalQty = 0.0;
    $totalSaleValue = 0.0;
    $totalTax = 0.0;
    $mappedItems = [];

    foreach ($items as $item) {
        $qty = abs((float)$item['quantity']);
        $netSale = round_money(abs((float)$item['quantity'] * (float)$item['unit_price'] - (float)$item['discount_amount']));
        $tax = round_money(abs((float)$item['tax_charged']));
        $disc = round_money(abs((float)$item['discount_amount']));
        $prodId = (int)($item['product_id'] ?? 0);
        $pct = normalize_pct_code($pctCodesByProductId[$prodId] ?? ($item['hs_code'] ?? null));

        $totalQty = round_money($totalQty + $qty);
        $totalSaleValue = round_money($totalSaleValue + $netSale);
        $totalTax = round_money($totalTax + $tax);

        $mappedItems[] = [
            'ItemCode' => (string)$item['sku'],
            'ItemName' => (string)$item['item_name'],
            'Quantity' => $qty,
            'PCTCode' => $pct,
            'TaxRate' => (float)$item['tax_rate'],
            'SaleValue' => $netSale,
            'TotalAmount' => round_money($netSale + $tax),
            'TaxCharged' => $tax,
            'Discount' => $disc,
            'FurtherTax' => 0,
            'InvoiceType' => $fbrInvoiceType,
            'RefUSIN' => $refUsin,
        ];
    }

    $trimmedPosId = trim($posId);
    $numericPosId = preg_match('/^\d+$/', $trimmedPosId) ? (int)$trimmedPosId : $trimmedPosId;

    return [
        'InvoiceNumber' => '',
        'POSID' => $numericPosId,
        'USIN' => (string)$invoice['usin'],
        'DateTime' => substr(str_replace('T', ' ', (string)$invoice['created_at']), 0, 19),
        'BuyerNTN' => $buyerNtn,
        'BuyerCNIC' => $buyerCnic,
        'BuyerName' => (string)$invoice['customer_name'],
        'BuyerPhoneNumber' => $buyerPhone,
        'TotalBillAmount' => round_money(abs((float)$invoice['total_amount'])),
        'TotalQuantity' => $totalQty,
        'TotalSaleValue' => $totalSaleValue,
        'TotalTaxCharged' => $totalTax,
        'Discount' => round_money(abs((float)$invoice['discount_total'])),
        'FurtherTax' => 0,
        'PaymentMode' => map_payment_mode_to_fbr((string)$invoice['payment_mode']),
        'InvoiceType' => $fbrInvoiceType,
        'RefUSIN' => $refUsin,
        'Items' => $mappedItems,
    ];
}

function build_fbr_qr_payload(array $invoice): string
{
    $fbrNo = trim((string)($invoice['fbr_invoice_no'] ?? ''));
    if ($fbrNo !== '') {
        return $fbrNo;
    }

    $posId = $invoice['fbr_pos_id'] ?? '';
    $usin = (string)$invoice['usin'];
    $invoiceNo = (string)$invoice['invoice_no'];
    $total = round_money((float)$invoice['total_amount']);

    return "PENDING_FBR|POSID={$posId}|USIN={$usin}|INV={$invoiceNo}|TOTAL={$total}";
}

function extract_fbr_error_message(array $parsed, int $httpCode): string
{
    if (!empty($parsed['Errors'])) {
        if (is_string($parsed['Errors']) && trim($parsed['Errors']) !== '') {
            return trim($parsed['Errors']);
        }
        if (is_array($parsed['Errors'])) {
            return implode('; ', array_map(static function ($e): string {
                return is_string($e) ? $e : (string)json_encode($e);
            }, $parsed['Errors']));
        }
    }
    if (is_string($parsed['Response'] ?? null) && trim($parsed['Response']) !== '') {
        return trim($parsed['Response']);
    }
    if (is_string($parsed['Message'] ?? null) && trim($parsed['Message']) !== '') {
        return trim($parsed['Message']);
    }
    if (is_string($parsed['message'] ?? null) && trim($parsed['message']) !== '') {
        return trim($parsed['message']);
    }
    return "FBR returned HTTP {$httpCode}";
}

function dispatch_to_fbr(string $mode, string $token, array $payload, bool $simulateOffline = false): array
{
    if ($simulateOffline) {
        return [
            'success' => false,
            'httpStatus' => 503,
            'fbrInvoiceNo' => null,
            'errorMessage' => 'Simulated offline / FBR gateway timeout. Queued for retry.',
            'requestPayload' => $payload,
            'responsePayload' => json_encode(['Code' => '503', 'Response' => 'Offline simulation active']),
        ];
    }

    if ($mode === 'MOCK') {
        $suffix = substr((string)(int)(microtime(true) * 1000), -8);
        $posDigits = preg_replace('/\D/', '', (string)($payload['POSID'] ?? '100001')) ?: '100001';
        $posStr = substr($posDigits, 0, 6);
        $dateCompact = str_replace('-', '', substr((string)$payload['DateTime'], 2, 8));
        $generatedNo = "{$posStr}{$dateCompact}{$suffix}";

        return [
            'success' => true,
            'httpStatus' => 200,
            'fbrInvoiceNo' => $generatedNo,
            'errorMessage' => null,
            'requestPayload' => $payload,
            'responsePayload' => json_encode([
                'InvoiceNumber' => $generatedNo,
                'Code' => '100',
                'Response' => 'Invoice received successfully (Mock FBR Mode)',
                'Errors' => '',
            ]),
        ];
    }

    $endpoint = FBR_ENDPOINTS[$mode] ?? null;
    if ($endpoint === null) {
        return [
            'success' => false,
            'httpStatus' => 400,
            'fbrInvoiceNo' => null,
            'errorMessage' => "Unsupported FBR mode: {$mode}",
            'requestPayload' => $payload,
            'responsePayload' => json_encode(['error' => 'Unsupported FBR mode']),
        ];
    }

    if (trim($token) === '') {
        return [
            'success' => false,
            'httpStatus' => 401,
            'fbrInvoiceNo' => null,
            'errorMessage' => "FBR {$mode} Bearer Token is not configured for this terminal.",
            'requestPayload' => $payload,
            'responsePayload' => json_encode(['error' => 'Missing FBR Bearer Token']),
        ];
    }

    if (!function_exists('curl_init')) {
        return [
            'success' => false,
            'httpStatus' => null,
            'fbrInvoiceNo' => null,
            'errorMessage' => 'PHP cURL extension is required for live FBR requests.',
            'requestPayload' => $payload,
            'responsePayload' => json_encode(['error' => 'Missing php-curl']),
        ];
    }

    $ch = curl_init($endpoint);
    $jsonBody = json_encode($payload);
    curl_setopt_array($ch, [
        CURLOPT_POST => true,
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT => 15,
        CURLOPT_HTTPHEADER => [
            'Authorization: Bearer ' . trim($token),
            'Content-Type: application/json',
        ],
        CURLOPT_POSTFIELDS => $jsonBody,
    ]);

    $raw = curl_exec($ch);
    $curlErr = curl_error($ch);
    $httpCode = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);

    if ($raw === false) {
        return [
            'success' => false,
            'httpStatus' => null,
            'fbrInvoiceNo' => null,
            'errorMessage' => $curlErr !== '' ? $curlErr : 'Network error contacting FBR',
            'requestPayload' => $payload,
            'responsePayload' => json_encode(['error' => $curlErr]),
        ];
    }

    $parsed = json_decode((string)$raw, true);
    if (!is_array($parsed)) {
        $parsed = ['raw' => (string)$raw];
    }

    $invNo = isset($parsed['InvoiceNumber']) && is_string($parsed['InvoiceNumber']) && trim($parsed['InvoiceNumber']) !== ''
        ? trim($parsed['InvoiceNumber'])
        : null;
    $code = isset($parsed['Code']) ? trim((string)$parsed['Code']) : '';

    if ($httpCode >= 200 && $httpCode < 300 && $invNo !== null && ($code === '' || $code === '100')) {
        return [
            'success' => true,
            'httpStatus' => $httpCode,
            'fbrInvoiceNo' => $invNo,
            'errorMessage' => null,
            'requestPayload' => $payload,
            'responsePayload' => (string)$raw,
        ];
    }

    $errMsg = extract_fbr_error_message($parsed, $httpCode);

    return [
        'success' => false,
        'httpStatus' => $httpCode,
        'fbrInvoiceNo' => null,
        'errorMessage' => $errMsg,
        'requestPayload' => $payload,
        'responsePayload' => (string)$raw,
    ];
}

function test_fbr_connection(string $mode, string $posId, string $token, bool $sendSampleSandboxInvoice = false): array
{
    $cleanPosId = trim($posId);
    $cleanToken = trim($token);
    $endpoint = $mode === 'MOCK' ? 'LOCAL_MOCK' : (FBR_ENDPOINTS[$mode] ?? '');

    if ($cleanPosId === '') {
        return [
            'ok' => false,
            'mode' => $mode,
            'endpoint' => $endpoint,
            'httpStatus' => null,
            'fbrInvoiceNo' => null,
            'message' => 'FBR POS ID is required before testing.',
        ];
    }

    if ($mode === 'MOCK') {
        $prefix = substr(preg_replace('/\D/', '', $cleanPosId) ?: '104521', 0, 6);
        return [
            'ok' => true,
            'mode' => $mode,
            'endpoint' => 'LOCAL_MOCK',
            'httpStatus' => 200,
            'fbrInvoiceNo' => $prefix . 'TEST001',
            'message' => 'Local MOCK mode is active. Invoices will receive simulated FBR numbers.',
        ];
    }

    if ($endpoint === '') {
        return [
            'ok' => false,
            'mode' => $mode,
            'endpoint' => '',
            'httpStatus' => 400,
            'fbrInvoiceNo' => null,
            'message' => "Unsupported FBR mode: {$mode}",
        ];
    }

    if ($cleanToken === '') {
        return [
            'ok' => false,
            'mode' => $mode,
            'endpoint' => $endpoint,
            'httpStatus' => 401,
            'fbrInvoiceNo' => null,
            'message' => "FBR {$mode} Bearer Token is required.",
        ];
    }

    if ($mode === 'SANDBOX' && $sendSampleSandboxInvoice) {
        $numericPosId = preg_match('/^\d+$/', $cleanPosId) ? (int)$cleanPosId : $cleanPosId;
        $samplePayload = [
            'InvoiceNumber' => '',
            'POSID' => $numericPosId,
            'USIN' => 'TEST-' . $cleanPosId . '-' . time(),
            'DateTime' => date('Y-m-d H:i:s'),
            'BuyerNTN' => '',
            'BuyerCNIC' => '',
            'BuyerName' => 'Walk-In Sandbox Test',
            'BuyerPhoneNumber' => '',
            'TotalBillAmount' => 118,
            'TotalQuantity' => 1,
            'TotalSaleValue' => 100,
            'TotalTaxCharged' => 18,
            'Discount' => 0,
            'FurtherTax' => 0,
            'PaymentMode' => 1,
            'InvoiceType' => 1,
            'RefUSIN' => null,
            'Items' => [
                [
                    'ItemCode' => 'TEST-001',
                    'ItemName' => 'Sandbox Connectivity Test Item',
                    'Quantity' => 1,
                    'PCTCode' => '39172390',
                    'TaxRate' => 18,
                    'SaleValue' => 100,
                    'TotalAmount' => 118,
                    'TaxCharged' => 18,
                    'Discount' => 0,
                    'FurtherTax' => 0,
                    'InvoiceType' => 1,
                    'RefUSIN' => null,
                ],
            ],
        ];
        $res = dispatch_to_fbr($mode, $cleanToken, $samplePayload, false);
        return [
            'ok' => (bool)$res['success'],
            'mode' => $mode,
            'endpoint' => $endpoint,
            'httpStatus' => $res['httpStatus'],
            'fbrInvoiceNo' => $res['fbrInvoiceNo'],
            'message' => $res['success']
                ? 'Sandbox Connected! FBR issued test Invoice # ' . $res['fbrInvoiceNo']
                : 'Sandbox responded (HTTP ' . ($res['httpStatus'] ?? 'ERR') . '): ' . ($res['errorMessage'] ?? 'Connection failed'),
            'rawResponse' => $res['responsePayload'],
        ];
    }

    if (!function_exists('curl_init')) {
        return [
            'ok' => false,
            'mode' => $mode,
            'endpoint' => $endpoint,
            'httpStatus' => null,
            'fbrInvoiceNo' => null,
            'message' => 'PHP cURL extension is required for live FBR requests.',
        ];
    }

    $ch = curl_init($endpoint);
    curl_setopt_array($ch, [
        CURLOPT_POST => true,
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT => 12,
        CURLOPT_HTTPHEADER => [
            'Authorization: Bearer ' . $cleanToken,
            'Content-Type: application/json',
        ],
        CURLOPT_POSTFIELDS => '{}',
    ]);
    $raw = curl_exec($ch);
    $curlErr = curl_error($ch);
    $httpCode = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);

    if ($raw === false) {
        return [
            'ok' => false,
            'mode' => $mode,
            'endpoint' => $endpoint,
            'httpStatus' => null,
            'fbrInvoiceNo' => null,
            'message' => "Cannot reach FBR {$mode} Gateway: " . ($curlErr !== '' ? $curlErr : 'Network error'),
        ];
    }

    if ($httpCode === 401 || $httpCode === 403) {
        return [
            'ok' => false,
            'mode' => $mode,
            'endpoint' => $endpoint,
            'httpStatus' => $httpCode,
            'fbrInvoiceNo' => null,
            'message' => "FBR Gateway reached, but Bearer Token was rejected (HTTP {$httpCode}). Check your token.",
            'rawResponse' => (string)$raw,
        ];
    }

    $ok = ($httpCode >= 200 && $httpCode < 500);
    return [
        'ok' => $ok,
        'mode' => $mode,
        'endpoint' => $endpoint,
        'httpStatus' => $httpCode,
        'fbrInvoiceNo' => null,
        'message' => $ok
            ? "FBR {$mode} Gateway reachable & token accepted (HTTP {$httpCode})."
            : "FBR {$mode} Gateway returned server error (HTTP {$httpCode}).",
        'rawResponse' => (string)$raw,
    ];
}
