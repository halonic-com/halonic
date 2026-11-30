---
"@halonicjs/app-studio": patch
---

Integrations no longer reach AWS's EKS Pod Identity address `fd00:ec2::23` under the home-network setting; it counts as a cloud credential service, like `fd00:ec2::254`.
