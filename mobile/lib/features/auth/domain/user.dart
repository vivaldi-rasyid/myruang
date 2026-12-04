enum UserRole { student, admin }

class AppUser {
  const AppUser({
    required this.id,
    required this.name,
    required this.email,
    required this.role,
    this.nimNip,
    this.mustChangePassword = false,
  });

  final String id;
  final String name;
  final String email;
  final String? nimNip;
  final UserRole role;
  final bool mustChangePassword;

  factory AppUser.fromJson(Map<String, dynamic> j) => AppUser(
        id: j['id'] as String,
        name: j['name'] as String,
        email: j['email'] as String,
        nimNip: j['nimNip'] as String?,
        role: j['role'] == 'ADMIN' ? UserRole.admin : UserRole.student,
        mustChangePassword: j['mustChangePassword'] == true,
      );
}
