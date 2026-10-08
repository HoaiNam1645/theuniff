<?php

namespace App\Http\Controllers;

use App\Constants\HttpCode;
use App\Models\Role;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Validation\Rule;

class RoleController extends Controller
{
    /**
     * List roles with optional search + user/permission counts.
     */
    public function index(Request $request): JsonResponse
    {
        try {
            $search = trim((string) $request->input('search', ''));

            $query = Role::query()
                ->withCount(['users', 'permissions']);

            if ($search !== '') {
                $query->where(function ($q) use ($search) {
                    $q->where('name', 'like', "%{$search}%")
                        ->orWhere('display_name', 'like', "%{$search}%")
                        ->orWhere('description', 'like', "%{$search}%");
                });
            }

            $roles = $query->orderBy('id')->get();

            return response()->json([
                'code' => HttpCode::SUCCESS,
                'status' => true,
                'message' => 'Roles retrieved successfully',
                'data' => $roles,
            ], HttpCode::SUCCESS);
        } catch (\Exception $e) {
            Log::error('Failed to list roles', ['error' => $e->getMessage()]);
            return response()->json([
                'code' => HttpCode::SERVER_ERROR,
                'status' => false,
                'message' => 'Failed to list roles: ' . $e->getMessage(),
            ], HttpCode::SERVER_ERROR);
        }
    }

    /**
     * Show a single role with permissions + user count.
     */
    public function show(int $id): JsonResponse
    {
        try {
            $role = Role::with('permissions')
                ->withCount(['users', 'permissions'])
                ->findOrFail($id);

            return response()->json([
                'code' => HttpCode::SUCCESS,
                'status' => true,
                'message' => 'Role retrieved successfully',
                'data' => $role,
            ], HttpCode::SUCCESS);
        } catch (\Exception $e) {
            Log::error('Failed to get role', ['id' => $id, 'error' => $e->getMessage()]);
            return response()->json([
                'code' => HttpCode::NOT_FOUND,
                'status' => false,
                'message' => 'Role not found',
            ], HttpCode::NOT_FOUND);
        }
    }

    /**
     * Create a new role.
     */
    public function store(Request $request): JsonResponse
    {
        try {
            $validated = $request->validate([
                'name' => 'required|string|max:64|unique:roles,name',
                'display_name' => 'nullable|string|max:128',
                'description' => 'nullable|string|max:255',
            ]);

            // Roles created via UI are user-defined → removable by default
            $validated['removable'] = true;
            $validated['display_name'] = $validated['display_name'] ?? $validated['name'];

            $role = Role::create($validated);

            Log::info('Created role', ['id' => $role->id, 'name' => $role->name]);

            return response()->json([
                'code' => HttpCode::CREATED,
                'status' => true,
                'message' => 'Role created successfully',
                'data' => $role->loadCount(['users', 'permissions']),
            ], HttpCode::CREATED);
        } catch (\Illuminate\Validation\ValidationException $e) {
            return response()->json([
                'code' => HttpCode::VALIDATION_ERROR,
                'status' => false,
                'message' => 'Validation failed',
                'errors' => $e->errors(),
            ], HttpCode::VALIDATION_ERROR);
        } catch (\Exception $e) {
            Log::error('Failed to create role', ['error' => $e->getMessage()]);
            return response()->json([
                'code' => HttpCode::SERVER_ERROR,
                'status' => false,
                'message' => 'Failed to create role: ' . $e->getMessage(),
            ], HttpCode::SERVER_ERROR);
        }
    }

    /**
     * Update an existing role. System roles (removable=false) cannot have their `name` changed
     * because permission checks throughout the codebase rely on the role name string.
     */
    public function update(Request $request, int $id): JsonResponse
    {
        try {
            $role = Role::findOrFail($id);

            $rules = [
                'name' => ['required', 'string', 'max:64', Rule::unique('roles', 'name')->ignore($role->id)],
                'display_name' => 'nullable|string|max:128',
                'description' => 'nullable|string|max:255',
            ];
            $validated = $request->validate($rules);

            // Protect the `name` of system roles — display_name/description are still editable.
            if (!$role->removable && $validated['name'] !== $role->name) {
                return response()->json([
                    'code' => HttpCode::FORBIDDEN,
                    'status' => false,
                    'message' => 'System roles cannot be renamed. You can still edit display name and description.',
                ], HttpCode::FORBIDDEN);
            }

            $role->update($validated);

            Log::info('Updated role', ['id' => $role->id, 'name' => $role->name]);

            return response()->json([
                'code' => HttpCode::SUCCESS,
                'status' => true,
                'message' => 'Role updated successfully',
                'data' => $role->loadCount(['users', 'permissions']),
            ], HttpCode::SUCCESS);
        } catch (\Illuminate\Validation\ValidationException $e) {
            return response()->json([
                'code' => HttpCode::VALIDATION_ERROR,
                'status' => false,
                'message' => 'Validation failed',
                'errors' => $e->errors(),
            ], HttpCode::VALIDATION_ERROR);
        } catch (\Exception $e) {
            Log::error('Failed to update role', ['id' => $id, 'error' => $e->getMessage()]);
            return response()->json([
                'code' => HttpCode::SERVER_ERROR,
                'status' => false,
                'message' => 'Failed to update role: ' . $e->getMessage(),
            ], HttpCode::SERVER_ERROR);
        }
    }

    /**
     * Delete a role. Blocked when the role is a system role OR still has users assigned.
     */
    public function destroy(int $id): JsonResponse
    {
        try {
            $role = Role::withCount('users')->findOrFail($id);

            if (!$role->removable) {
                return response()->json([
                    'code' => HttpCode::FORBIDDEN,
                    'status' => false,
                    'message' => 'This is a system role and cannot be deleted.',
                ], HttpCode::FORBIDDEN);
            }

            if ($role->users_count > 0) {
                return response()->json([
                    'code' => HttpCode::CONFLICT,
                    'status' => false,
                    'message' => "Cannot delete role: {$role->users_count} user(s) still assigned to it. Reassign them first.",
                ], HttpCode::CONFLICT);
            }

            DB::beginTransaction();
            $role->permissions()->detach();
            $role->delete();
            DB::commit();

            Log::info('Deleted role', ['id' => $id, 'name' => $role->name]);

            return response()->json([
                'code' => HttpCode::SUCCESS,
                'status' => true,
                'message' => 'Role deleted successfully',
            ], HttpCode::SUCCESS);
        } catch (\Exception $e) {
            DB::rollBack();
            Log::error('Failed to delete role', ['id' => $id, 'error' => $e->getMessage()]);
            return response()->json([
                'code' => HttpCode::SERVER_ERROR,
                'status' => false,
                'message' => 'Failed to delete role: ' . $e->getMessage(),
            ], HttpCode::SERVER_ERROR);
        }
    }

    /**
     * List users assigned to a role — used by the UI before deletion to show who blocks it.
     */
    public function users(int $id): JsonResponse
    {
        try {
            $role = Role::findOrFail($id);
            $users = User::where('role_id', $id)
                ->select('id', 'username', 'email')
                ->orderBy('username')
                ->get();

            return response()->json([
                'code' => HttpCode::SUCCESS,
                'status' => true,
                'data' => [
                    'role' => $role,
                    'users' => $users,
                ],
            ], HttpCode::SUCCESS);
        } catch (\Exception $e) {
            Log::warning('Failed to load role users', ['id' => $id, 'error' => $e->getMessage()]);
            return response()->json([
                'code' => HttpCode::NOT_FOUND,
                'status' => false,
                'message' => 'Role not found',
            ], HttpCode::NOT_FOUND);
        }
    }
}
