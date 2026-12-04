import 'package:flutter/material.dart';

import '../theme/tokens.dart';

/// Figma `Skeleton` — blok placeholder berdenyut (Card/Row/Text).
class Skeleton extends StatefulWidget {
  const Skeleton({super.key, this.width, this.height = 16, this.radius});
  const Skeleton.card({super.key})
      : width = double.infinity,
        height = 120,
        radius = AppRadius.lg;
  const Skeleton.row({super.key})
      : width = double.infinity,
        height = 56,
        radius = AppRadius.md;
  const Skeleton.text({super.key, this.width = 160})
      : height = 14,
        radius = AppRadius.sm;

  final double? width;
  final double height;
  final double? radius;

  @override
  State<Skeleton> createState() => _SkeletonState();
}

class _SkeletonState extends State<Skeleton>
    with SingleTickerProviderStateMixin {
  late final AnimationController _ctl = AnimationController(
      vsync: this, duration: const Duration(milliseconds: 900))
    ..repeat(reverse: true);

  @override
  void dispose() {
    _ctl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final reduce = MediaQuery.of(context).disableAnimations;
    return ExcludeSemantics(
      child: AnimatedBuilder(
        animation: _ctl,
        builder: (_, _) => Container(
          width: widget.width,
          height: widget.height,
          decoration: BoxDecoration(
            color: Color.lerp(c.borderDefault, c.bgSubtle,
                reduce ? 0.5 : _ctl.value),
            borderRadius: BorderRadius.circular(widget.radius ?? AppRadius.sm),
          ),
        ),
      ),
    );
  }
}
