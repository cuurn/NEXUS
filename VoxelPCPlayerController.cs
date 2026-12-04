using UnityEngine;

/// <summary>
/// Basic keyboard/mouse test controller for the voxel destruction prototype.
/// Attach to a Capsule with a CharacterController and a child Camera.
/// </summary>
[RequireComponent(typeof(CharacterController))]
public class VoxelPCPlayerController : MonoBehaviour
{
    [Header("References")]
    public Camera playerCamera;

    [Header("Movement")]
    public float moveSpeed = 5f;
    public float jumpHeight = 1.15f;
    public float gravity = -20f;
    public float mouseSensitivity = 2f;

    [Header("Interaction")]
    public float reach = 7f;
    public float damageRadius = 0.22f;
    public float pickupDistance = 2.5f;
    public float throwImpulse = 9f;
    public LayerMask interactionMask = ~0;

    private CharacterController controller;
    private float verticalSpeed;
    private float pitch;
    private Rigidbody heldBody;
    private bool cursorLocked = true;

    private void Awake()
    {
        controller = GetComponent<CharacterController>();
        if (playerCamera == null) playerCamera = GetComponentInChildren<Camera>();
        SetCursor(true);
    }

    private void Update()
    {
        if (Input.GetKeyDown(KeyCode.Escape)) SetCursor(false);
        if (Input.GetMouseButtonDown(0) && !cursorLocked) SetCursor(true);

        if (cursorLocked && playerCamera != null) {
            transform.Rotate(Vector3.up * (Input.GetAxis("Mouse X") * mouseSensitivity));
            pitch = Mathf.Clamp(pitch - Input.GetAxis("Mouse Y") * mouseSensitivity, -85f, 85f);
            playerCamera.transform.localRotation = Quaternion.Euler(pitch, 0f, 0f);
        }

        MovePlayer();

        if (cursorLocked && Input.GetMouseButtonDown(0)) Damage();
        if (Input.GetMouseButtonDown(1)) {
            if (heldBody != null) Drop();
            else Pickup();
        }
        if (Input.GetKeyDown(KeyCode.F) && heldBody != null) Throw();
    }

    private void LateUpdate()
    {
        if (heldBody == null || playerCamera == null) return;
        Vector3 target = playerCamera.transform.position + playerCamera.transform.forward * pickupDistance;
        heldBody.MovePosition(Vector3.Lerp(heldBody.position, target, Time.deltaTime * 14f));
    }

    private void MovePlayer()
    {
        bool grounded = controller.isGrounded;
        if (grounded && verticalSpeed < 0f) verticalSpeed = -2f;

        Vector3 input = transform.right * Input.GetAxisRaw("Horizontal") +
                        transform.forward * Input.GetAxisRaw("Vertical");
        input = Vector3.ClampMagnitude(input, 1f);
        controller.Move(input * moveSpeed * Time.deltaTime);

        if (grounded && Input.GetKeyDown(KeyCode.Space))
            verticalSpeed = Mathf.Sqrt(jumpHeight * -2f * gravity);

        verticalSpeed += gravity * Time.deltaTime;
        controller.Move(Vector3.up * verticalSpeed * Time.deltaTime);
    }

    private void Damage()
    {
        if (playerCamera == null) return;
        if (!Physics.Raycast(playerCamera.transform.position, playerCamera.transform.forward,
                             out RaycastHit hit, reach, interactionMask, QueryTriggerInteraction.Ignore))
            return;

        ObjDestructible destructible = hit.collider.GetComponentInParent<ObjDestructible>();
        if (destructible != null) {
            destructible.DamageAtWorldPosition(hit.point, damageRadius, hit.normal);
            return;
        }

        if (hit.rigidbody != null && !hit.rigidbody.isKinematic)
            hit.rigidbody.AddForceAtPosition(playerCamera.transform.forward * 2f, hit.point, ForceMode.Impulse);
    }

    private void Pickup()
    {
        if (playerCamera == null) return;
        if (!Physics.Raycast(playerCamera.transform.position, playerCamera.transform.forward,
                             out RaycastHit hit, reach, interactionMask, QueryTriggerInteraction.Ignore))
            return;

        Rigidbody rb = hit.rigidbody;
        if (rb == null || rb.isKinematic) return;

        heldBody = rb;
        heldBody.useGravity = false;
        heldBody.velocity = Vector3.zero;
        heldBody.angularVelocity = Vector3.zero;
        heldBody.drag = 8f;
        heldBody.angularDrag = 8f;
    }

    private void Drop()
    {
        if (heldBody == null) return;
        heldBody.useGravity = true;
        heldBody.drag = 0f;
        heldBody.angularDrag = 0.05f;
        heldBody = null;
    }

    private void Throw()
    {
        Rigidbody rb = heldBody;
        Drop();
        if (rb != null && playerCamera != null)
            rb.AddForce(playerCamera.transform.forward * throwImpulse, ForceMode.Impulse);
    }

    private void SetCursor(bool locked)
    {
        cursorLocked = locked;
        Cursor.lockState = locked ? CursorLockMode.Locked : CursorLockMode.None;
        Cursor.visible = !locked;
    }

    private void OnDisable()
    {
        if (heldBody != null) Drop();
        Cursor.lockState = CursorLockMode.None;
        Cursor.visible = true;
    }
}
