<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::table('roles')->updateOrInsert(
            ['id' => 13],
            [
                'name' => 'Accountant',
                'display_name' => 'Accountant',
                'description' => 'Read-only accounting access to dashboard, stock, attendance, and payroll',
                'removable' => false,
                'updated_at' => now(),
                'created_at' => now(),
            ]
        );

        $permissions = [
            ['name' => 'dashboard.view', 'display_name' => 'Xem Dashboard', 'group' => 'Dashboard', 'route' => '/dashboard/*', 'method' => 'GET'],
            ['name' => 'stock.view', 'display_name' => 'Xem tồn kho', 'group' => 'Stock', 'route' => '/stock', 'method' => 'GET'],
            ['name' => 'stock.update', 'display_name' => 'Cập nhật tồn kho', 'group' => 'Stock', 'route' => '/stock/*', 'method' => 'PUT'],
            ['name' => 'stock.import', 'display_name' => 'Import tồn kho', 'group' => 'Stock', 'route' => '/stock/imports', 'method' => 'POST'],
            ['name' => 'stock.export', 'display_name' => 'Export tồn kho', 'group' => 'Stock', 'route' => '/stock/exports', 'method' => 'GET'],
            ['name' => 'stock.shortage', 'display_name' => 'Xem báo cáo thiếu hàng', 'group' => 'Stock', 'route' => '/stock/shortage/*', 'method' => 'GET'],
            ['name' => 'stock.audit_logs', 'display_name' => 'Xem lịch sử thay đổi kho', 'group' => 'Stock', 'route' => '/stock/audit-logs', 'method' => 'GET'],
            ['name' => 'attendance.view', 'display_name' => 'Xem chấm công', 'group' => 'Attendance', 'route' => '/attendances', 'method' => 'GET'],
            ['name' => 'attendance.import', 'display_name' => 'Import chấm công', 'group' => 'Attendance', 'route' => '/attendances/import', 'method' => 'POST'],
            ['name' => 'payroll.view', 'display_name' => 'Xem HR & Payroll', 'group' => 'Payroll', 'route' => '/payroll/*', 'method' => 'GET'],
            ['name' => 'payroll.manage', 'display_name' => 'Quản lý HR & Payroll', 'group' => 'Payroll', 'route' => '/payroll/*', 'method' => '*'],
        ];

        foreach ($permissions as $permission) {
            DB::table('permissions')->updateOrInsert(
                ['name' => $permission['name']],
                $permission + [
                    'removable' => false,
                    'updated_at' => now(),
                    'created_at' => now(),
                ]
            );
        }

        $this->grantPermissions('Accountant', [
            'dashboard.view',
            'stock.view',
            'stock.shortage',
            'stock.audit_logs',
            'attendance.view',
            'payroll.view',
        ]);

        foreach (['Admin', 'Support', 'HR'] as $roleName) {
            $this->grantPermissions($roleName, array_column($permissions, 'name'));
        }

        $this->grantPermissions('Staff', [
            'dashboard.view',
            'stock.view',
            'stock.update',
            'stock.import',
            'stock.export',
            'stock.shortage',
            'stock.audit_logs',
            'attendance.view',
            'attendance.import',
            'payroll.view',
            'payroll.manage',
        ]);
    }

    public function down(): void
    {
        $roleId = DB::table('roles')->where('name', 'Accountant')->value('id');
        if ($roleId) {
            DB::table('permission_role')->where('role_id', $roleId)->delete();
            DB::table('roles')->where('id', $roleId)->delete();
        }
    }

    private function grantPermissions(string $roleName, array $permissionNames): void
    {
        $roleId = DB::table('roles')->where('name', $roleName)->value('id');
        if (!$roleId) {
            return;
        }

        $permissionIds = DB::table('permissions')
            ->whereIn('name', $permissionNames)
            ->pluck('id');

        foreach ($permissionIds as $permissionId) {
            DB::table('permission_role')->updateOrInsert([
                'role_id' => $roleId,
                'permission_id' => $permissionId,
            ]);
        }
    }
};
