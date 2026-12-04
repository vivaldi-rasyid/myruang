import 'package:flutter/material.dart';

import '../theme/tokens.dart';

/// Layar sementara sampai Unit 6B–6E mengisinya.
class PlaceholderPage extends StatelessWidget {
  const PlaceholderPage({super.key, required this.title, this.loading = false});
  final String title;
  final bool loading;

  @override
  Widget build(BuildContext context) => Scaffold(
        body: Center(
          child: Column(mainAxisSize: MainAxisSize.min, children: [
            Text(title,
                style: AppText.h1.copyWith(color: context.colors.textPrimary)),
            if (loading) ...[
              const SizedBox(height: AppSpace.s4),
              const CircularProgressIndicator(),
            ],
          ]),
        ),
      );
}
