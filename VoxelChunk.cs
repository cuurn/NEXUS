using UnityEngine;

/// <summary>
/// Physics setup for a detached voxel fragment.
/// Its mass is proportional to the number of voxels it contains.
/// </summary>
[DisallowMultipleComponent]
[RequireComponent(typeof(MeshFilter), typeof(MeshRenderer))]
public class VoxelChunk : MonoBehaviour
{
    [Min(0.001f)] public float massPerVoxel = 0.08f;
    public int voxelCount = 1;
    public Rigidbody Body { get; private set; }

    public void Initialize(int voxels, float perVoxelMass, Vector3 impactPoint,
                           float explosionForce, float explosionRadius)
    {
        voxelCount = Mathf.Max(1, voxels);
        massPerVoxel = Mathf.Max(0.001f, perVoxelMass);

        MeshFilter filter = GetComponent<MeshFilter>();
        Mesh mesh = filter.sharedMesh;

        MeshCollider collider = GetComponent<MeshCollider>();
        if (collider == null) collider = gameObject.AddComponent<MeshCollider>();
        collider.sharedMesh = mesh;
        collider.convex = true;

        Body = GetComponent<Rigidbody>();
        if (Body == null) Body = gameObject.AddComponent<Rigidbody>();
        Body.mass = Mathf.Max(0.01f, voxelCount * massPerVoxel);
        Body.interpolation = RigidbodyInterpolation.Interpolate;
        Body.collisionDetectionMode = CollisionDetectionMode.ContinuousDynamic;

        if (explosionForce > 0f)
            Body.AddExplosionForce(explosionForce, impactPoint, Mathf.Max(0.1f, explosionRadius),
                                   0.15f, ForceMode.Impulse);
    }
}
